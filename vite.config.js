import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), '.env.local');
  const out = {};
  if (!fs.existsSync(envPath)) return out;
  const raw = fs.readFileSync(envPath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq > 0) {
      out[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim();
    }
  }
  return out;
}

let memoizedApiKey = null;

function loadPlayncApiKey() {
  if (memoizedApiKey !== null) return memoizedApiKey;
  if (process.env.PLAYNC_API_KEY) {
    memoizedApiKey = process.env.PLAYNC_API_KEY.trim();
    return memoizedApiKey;
  }

  const dpapiPath = path.resolve(process.cwd(), '.plaync.key.dpapi');
  if (fs.existsSync(dpapiPath)) {
    try {
      const psScript = [
        'Add-Type -AssemblyName System.Security;',
        `$b = [Convert]::FromBase64String((Get-Content -Raw -LiteralPath '${dpapiPath.replace(/'/g, "''")}').Trim());`,
        '$u = [System.Security.Cryptography.ProtectedData]::Unprotect($b, $null, [System.Security.Cryptography.DataProtectionScope]::CurrentUser);',
        '[Console]::Out.Write([System.Text.Encoding]::UTF8.GetString($u));'
      ].join(' ');
      const decrypted = execFileSync(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-Command', psScript],
        { encoding: 'utf8', windowsHide: true, timeout: 5000 }
      ).trim();
      memoizedApiKey = decrypted;
      return memoizedApiKey;
    } catch (_) {
      memoizedApiKey = '';
      return '';
    }
  }

  memoizedApiKey = '';
  return '';
}

const HISTORY_DAYS = 31;
const HISTORY_FILE = path.resolve(process.cwd(), 'data', 'price-history-31d.json');
const CATALOG_FILE = path.resolve(process.cwd(), 'src', 'data', 'itemsCatalog.json');

function getLocalDateISO(ts = Date.now()) {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getCutoffDateISO(days = HISTORY_DAYS) {
  return getLocalDateISO(Date.now() - (days - 1) * 86400000);
}

function createHistoryStore() {
  let state = { lastSyncAt: 0, items: {} };
  let flushTimer = null;

  try {
    if (fs.existsSync(HISTORY_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(HISTORY_FILE, 'utf8'));
      if (parsed && typeof parsed === 'object' && parsed.items) {
        state = {
          lastSyncAt: Number(parsed.lastSyncAt) || 0,
          items: parsed.items
        };
      }
    }
  } catch (_) {}

  const scheduleFlush = () => {
    if (flushTimer) return;
    flushTimer = setTimeout(() => {
      flushTimer = null;
      try {
        fs.mkdirSync(path.dirname(HISTORY_FILE), { recursive: true });
        const tmp = `${HISTORY_FILE}.tmp`;
        fs.writeFileSync(tmp, JSON.stringify(state), 'utf8');
        fs.renameSync(tmp, HISTORY_FILE);
      } catch (_) {}
    }, 1500);
  };

  const record = (itemId, openPrice) => {
    if (!openPrice) return;
    const minVal = openPrice.min?.unit_price > 0 ? Math.round(openPrice.min.unit_price) : 0;
    const nowVal = openPrice.now?.unit_price > 0 ? Math.round(openPrice.now.unit_price) : 0;
    const samplePrice = minVal || nowVal;
    if (samplePrice <= 0) return;

    const key = String(itemId);
    const today = getLocalDateISO();
    const cutoff = getCutoffDateISO(HISTORY_DAYS);

    if (!state.items[key]) state.items[key] = {};
    const bucket = state.items[key];
    const cur = bucket[today];
    if (cur) {
      cur.sum += samplePrice;
      cur.cnt += 1;
      cur.min = Math.min(cur.min, samplePrice);
    } else {
      bucket[today] = { sum: samplePrice, cnt: 1, min: samplePrice };
    }

    for (const dKey of Object.keys(bucket)) {
      if (dKey < cutoff) delete bucket[dKey];
    }

    scheduleFlush();
  };

  const summarize = (itemId) => {
    const bucket = state.items[String(itemId)];
    if (!bucket) return null;
    const cutoff = getCutoffDateISO(HISTORY_DAYS);
    const dates = Object.keys(bucket)
      .filter((d) => d >= cutoff)
      .sort();
    if (dates.length === 0) return null;

    const daily = dates.slice(-HISTORY_DAYS).map((d) => {
      const e = bucket[d];
      const dayAvg = Math.round(e.sum / Math.max(1, e.cnt));
      return { d, v: dayAvg, min: e.min };
    });

    const avgMin = Math.round(daily.reduce((acc, x) => acc + x.v, 0) / daily.length);
    const lowest31d = Math.min(...daily.map((x) => x.min));
    return {
      avgMin,
      lowest31d,
      days: daily.length,
      daily: daily.map((x) => ({ d: x.d, v: x.v }))
    };
  };

  const setLastSyncAt = (ts) => {
    state.lastSyncAt = ts;
    scheduleFlush();
  };

  const getStatus = () => ({
    lastSyncAt: state.lastSyncAt,
    trackedItems: Object.keys(state.items).length
  });

  return { record, summarize, setLastSyncAt, getStatus };
}

function playncLivePriceProxy() {
  const cache = new Map();
  const inflight = new Map();
  let historyStore = null;
  let syncStarted = false;
  let isSyncing = false;

  const getStore = () => {
    if (!historyStore) historyStore = createHistoryStore();
    return historyStore;
  };

  const start3hHeroicLegendSync = () => {
    if (syncStarted) return;
    syncStarted = true;

    const env = loadEnvLocal();
    const intervalMs = Number(
      process.env.HISTORY_SYNC_INTERVAL_MS || env.HISTORY_SYNC_INTERVAL_MS || 10800000
    );

    const runSyncPass = async () => {
      if (isSyncing) return;
      const apiKey = loadPlayncApiKey();
      if (!apiKey) return;

      const store = getStore();
      const { lastSyncAt } = store.getStatus();
      if (lastSyncAt > 0 && Date.now() - lastSyncAt < intervalMs - 60000) {
        return;
      }

      let targetIds = [];
      try {
        if (!fs.existsSync(CATALOG_FILE)) return;
        const catalog = JSON.parse(fs.readFileSync(CATALOG_FILE, 'utf8'));
        targetIds = catalog
          .filter((it) => it.g === 'heroic' || it.g === 'legend')
          .map((it) => it.id);
      } catch (_) {
        return;
      }

      if (targetIds.length === 0) return;

      isSyncing = true;
      const apiBase = (
        process.env.PLAYNC_API_BASE ||
        env.PLAYNC_API_BASE ||
        'https://dev-api.plaync.com'
      ).replace(/\/+$/, '');

      let rateLimited = false;
      const CONCURRENCY = 4;

      try {
        for (let i = 0; i < targetIds.length && !rateLimited; i += CONCURRENCY) {
          const slice = targetIds.slice(i, i + CONCURRENCY);
          await Promise.all(
            slice.map(async (itemId) => {
              try {
                const res = await fetch(
                  `${apiBase}/l2m/v1.0/market/items/${itemId}/price?enchant_level=0`,
                  {
                    headers: {
                      Authorization: `Bearer ${apiKey}`,
                      Accept: 'application/json'
                    }
                  }
                );
                if (res.status === 429) {
                  rateLimited = true;
                  return;
                }
                if (!res.ok) return;
                const data = await res.json();
                store.record(itemId, data);
              } catch (_) {}
            })
          );
          if (!rateLimited) {
            await new Promise((r) => setTimeout(r, 250));
          }
        }
        if (!rateLimited) {
          store.setLastSyncAt(Date.now());
        }
      } finally {
        isSyncing = false;
      }
    };

    // Delay initial check slightly so server boot stays instant
    setTimeout(() => {
      runSyncPass();
    }, 8000);
    setInterval(runSyncPass, intervalMs);
  };

  const attachMiddleware = (middlewares) => {
    start3hHeroicLegendSync();

    middlewares.use('/api/history-status', (_req, res) => {
      const store = getStore();
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ ...store.getStatus(), syncing: isSyncing }));
    });

    middlewares.use('/api/live-price/', async (req, res) => {
      const idStr = (req.url || '').split('?')[0].replace(/^\/+/, '').trim();
      const itemId = Number(idStr);
      if (!Number.isInteger(itemId) || itemId <= 0) {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'invalid_item_id' }));
        return;
      }

      const env = loadEnvLocal();
      const apiKey = loadPlayncApiKey();
      const apiBase = (process.env.PLAYNC_API_BASE || env.PLAYNC_API_BASE || 'https://dev-api.plaync.com').replace(/\/+$/, '');
      const cacheMs = Number(process.env.LIVE_PRICE_CACHE_MS || env.LIVE_PRICE_CACHE_MS || 300000);
      const store = getStore();

      const now = Date.now();
      const cached = cache.get(itemId);
      if (cached && cached.expiresAt > now) {
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json');
        res.end(
          JSON.stringify({
            ...cached.payload,
            history31d: store.summarize(itemId) || cached.payload.history31d || null,
            cached: true
          })
        );
        return;
      }

      try {
        let task = inflight.get(itemId);
        if (!task) {
          task = (async () => {
            const openApiPromise = apiKey
              ? fetch(`${apiBase}/l2m/v1.0/market/items/${itemId}/price?enchant_level=0`, {
                  headers: {
                    Authorization: `Bearer ${apiKey}`,
                    Accept: 'application/json'
                  }
                }).then((r) => (r.ok ? r.json() : null))
              : Promise.resolve(null);

            const rankPromise = fetch(
              `https://api-goats.plaync.com/l2m/v2.0/price/search/item/${itemId}/rank?enchantLevel=0`,
              {
                headers: {
                  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                  Referer: 'https://lineage2m.plaync.com/',
                  Origin: 'https://lineage2m.plaync.com'
                }
              }
            ).then((r) => (r.ok ? r.json() : null));

            const [openPrice, rankData] = await Promise.all([openApiPromise, rankPromise]);

            if (openPrice) {
              store.record(itemId, openPrice);
            }

            const packOpen = (obj) =>
              obj && obj.unit_price != null
                ? [Math.round(obj.unit_price), obj.server_name || '', obj.world ? 1 : 0]
                : null;

            const fetchedAt = Date.now();
            const payload = {
              itemId,
              live: Boolean(openPrice),
              fetchedAt,
              cacheSec: Math.round(cacheMs / 1000),
              price: openPrice
                ? {
                    now: packOpen(openPrice.now),
                    min: packOpen(openPrice.min),
                    max: packOpen(openPrice.max),
                    last: packOpen(openPrice.last),
                    avg:
                      openPrice.avg && openPrice.avg.unit_price != null
                        ? Math.round(openPrice.avg.unit_price)
                        : null
                  }
                : null,
              rank: Array.isArray(rankData?.list)
                ? rankData.list
                    .slice(0, 10)
                    .map((r) => [r.serverName || '', Math.round(r.unitPrice || 0), r.world ? 1 : 0])
                : null,
              history31d: store.summarize(itemId)
            };

            cache.set(itemId, { payload, expiresAt: fetchedAt + cacheMs });
            return payload;
          })().finally(() => {
            inflight.delete(itemId);
          });
          inflight.set(itemId, task);
        }

        const payload = await task;
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ ...payload, cached: false }));
      } catch (err) {
        res.statusCode = 502;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'upstream_failed', message: err.message }));
      }
    });
  };

  return {
    name: 'plaync-live-price-proxy',
    configureServer(server) {
      attachMiddleware(server.middlewares);
    },
    configurePreviewServer(server) {
      attachMiddleware(server.middlewares);
    }
  };
}

function devEntryPlugin() {
  const entryPath = path.resolve(process.cwd(), 'src', 'entry.html');
  return {
    name: 'dev-entry-html',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const rawUrl = req.url || '/';
        const pathname = rawUrl.split('?')[0];
        if (pathname !== '/' && pathname !== '/index.html') {
          return next();
        }
        try {
          const template = fs.readFileSync(entryPath, 'utf8');
          const html = await server.transformIndexHtml(rawUrl, template);
          res.statusCode = 200;
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.end(html);
        } catch (err) {
          next(err);
        }
      });
    }
  };
}

function singleFileBuild() {
  let finalHtml = '';
  return {
    name: 'single-file-build',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const htmlKey = Object.keys(bundle).find((k) => k.endsWith('.html'));
      if (!htmlKey) return;

      const cssChunks = [];
      const jsChunks = [];

      for (const [key, item] of Object.entries(bundle)) {
        if (item.type === 'asset' && key.endsWith('.css')) {
          cssChunks.push(String(item.source));
          delete bundle[key];
        } else if (item.type === 'chunk' && key.endsWith('.js')) {
          jsChunks.push(item.code);
          delete bundle[key];
        }
      }

      let html = String(bundle[htmlKey].source);
      html = html.replace(/<link\b[^>]*rel="stylesheet"[^>]*href="[^"]*\/assets\/[^"]+"[^>]*>\s*/gi, '');
      html = html.replace(/<script\b[^>]*type="module"[^>]*src="[^"]*\/assets\/[^"]+"[^>]*><\/script>\s*/gi, '');

      const inlineCss = cssChunks.join('\n');
      const inlineJs = jsChunks.join('\n').replace(/<\/script>/gi, '<\\/script>');

      if (inlineCss) {
        html = html.replace('</head>', () => `<style>\n${inlineCss}\n</style>\n</head>`);
      }
      if (inlineJs) {
        html = html.replace('</body>', () => `<script>\n${inlineJs}\n</script>\n</body>`);
      }

      finalHtml = html;
      const htmlAsset = bundle[htmlKey];
      htmlAsset.source = html;
      if (htmlKey !== 'index.html') {
        htmlAsset.fileName = 'index.html';
        bundle['index.html'] = htmlAsset;
        delete bundle[htmlKey];
      }
    },
    closeBundle() {
      if (finalHtml) {
        fs.writeFileSync(path.resolve(process.cwd(), 'index.html'), finalHtml, 'utf8');
      }
    }
  };
}

export default defineConfig({
  plugins: [react(), devEntryPlugin(), playncLivePriceProxy(), singleFileBuild()],
  server: {
    host: true,
    port: 5173
  },
  build: {
    cssCodeSplit: false,
    assetsInlineLimit: 100000000,
    rollupOptions: {
      input: path.resolve(process.cwd(), 'src', 'entry.html'),
      output: {
        format: 'iife',
        inlineDynamicImports: true
      }
    }
  }
});
