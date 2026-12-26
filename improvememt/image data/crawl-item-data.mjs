import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SOURCE_ITEMS_JSON = path.resolve(__dirname, '..', 'image', 'items.json');
const NDJSON_PATH = path.join(__dirname, 'items_detail_db.ndjson');
const DB_JSON_PATH = path.join(__dirname, 'items_detail_db.json');
const SUMMARY_PATH = path.join(__dirname, 'summary.json');

const API_BASE = 'https://api-goats.plaync.com/l2m/v2.0';
const HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Referer: 'https://lineage2m.plaync.com/',
  Origin: 'https://lineage2m.plaync.com',
  'Accept-Language': 'ko-KR,ko;q=0.9'
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchJson(url, retries = 4) {
  let lastErr;
  for (let attempt = 1; attempt <= retries; attempt += 1) {
    try {
      const res = await fetch(url, { headers: HEADERS });
      if (res.status === 429) {
        const wait = 1000 * attempt + Math.floor(Math.random() * 400);
        await sleep(wait);
        continue;
      }
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      lastErr = err;
      await sleep(350 * attempt);
    }
  }
  throw lastErr;
}

async function runPool(tasks, concurrency) {
  let cursor = 0;
  const workers = Array.from({ length: concurrency }, async () => {
    while (cursor < tasks.length) {
      const idx = cursor++;
      await tasks[idx]();
    }
  });
  await Promise.all(workers);
}

async function loadCheckpoint() {
  const map = new Map();
  if (!existsSync(NDJSON_PATH)) return map;
  const raw = await fs.readFile(NDJSON_PATH, 'utf8');
  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const rec = JSON.parse(trimmed);
      if (rec && rec.itemId) map.set(rec.itemId, rec);
    } catch (_) {}
  }
  return map;
}

async function main() {
  const startedAt = new Date().toISOString();
  const startMs = Date.now();
  await fs.mkdir(__dirname, { recursive: true });

  const baseItems = JSON.parse(await fs.readFile(SOURCE_ITEMS_JSON, 'utf8'));
  const doneMap = await loadCheckpoint();
  const remaining = baseItems.filter((it) => !doneMap.has(it.itemId));

  console.log(
    `[START] Total: ${baseItems.length} | Cached: ${doneMap.size} | To fetch: ${remaining.length}`
  );

  let processed = doneMap.size;
  let failedCount = 0;
  let pendingLines = [];

  async function flushPending() {
    if (!pendingLines.length) return;
    const chunk = pendingLines.join('\n') + '\n';
    pendingLines = [];
    await fs.appendFile(NDJSON_PATH, chunk, 'utf8');
  }

  const tasks = remaining.map((base) => async () => {
    const id = base.itemId;
    try {
      const [detail, stats, rank] = await Promise.all([
        fetchJson(`${API_BASE}/game/item/${id}?enchantLevel=0`),
        fetchJson(`${API_BASE}/price/search/item/${id}/stats?enchantLevel=0`),
        fetchJson(`${API_BASE}/price/search/item/${id}/rank?enchantLevel=0`)
      ]);

      const record = {
        itemId: id,
        itemName: detail?.itemName || base.itemName,
        nameChosung: base.nameChosung,
        gradeId: detail?.grade ?? base.gradeId,
        grade: base.grade,
        gradeName: detail?.gradeName || base.gradeName,
        category: base.category,
        subCategory: detail?.categoryName || base.subCategory,
        imageFile: base.imageFile,
        imageHash: base.imageHash,
        sourceImageUrl: detail?.image || base.sourceImageUrl,
        detail: detail
          ? {
              enchantLevel: detail.enchantLevel ?? 0,
              safeEnchantLevel: detail.safeEnchantLevel ?? 0,
              tradable: Boolean(detail.tradable),
              tradableWorld: Boolean(detail.tradableWorld),
              enchantable: Boolean(detail.enchantable),
              droppable: Boolean(detail.droppable),
              storable: Boolean(detail.storable),
              collectionCount: detail.collectionCount ?? 0,
              material: detail.material || '',
              weight: detail.weight ?? 0,
              description: detail.description || '',
              options: Array.isArray(detail.options) ? detail.options : [],
              set: detail.set && Object.keys(detail.set).length > 0 ? detail.set : null
            }
          : null,
        priceStats: stats
          ? {
              now: stats.now || null,
              min: stats.min || null,
              max: stats.max || null,
              avg: stats.avg || null,
              last: stats.last || null
            }
          : null,
        serverRank: Array.isArray(rank?.list) ? rank.list : [],
        crawledAt: new Date().toISOString()
      };

      doneMap.set(id, record);
      pendingLines.push(JSON.stringify(record));
      processed += 1;

      if (pendingLines.length >= 100) {
        await flushPending();
      }
      if (processed % 250 === 0 || processed === baseItems.length) {
        const sec = ((Date.now() - startMs) / 1000).toFixed(1);
        console.log(`  Progress: ${processed} / ${baseItems.length} (${sec}s)`);
      }
    } catch (err) {
      failedCount += 1;
      console.error(`  Failed itemId=${id} (${base.itemName}): ${err.message}`);
    }
  });

  // Concurrency 10 items (30 parallel lightweight requests max)
  await runPool(tasks, 10);
  await flushPending();

  // Build final consolidated JSON DB sorted by grade desc, itemId asc
  const allRecords = [...doneMap.values()].sort(
    (a, b) => (b.gradeId || 0) - (a.gradeId || 0) || a.itemId - b.itemId
  );

  const byId = {};
  for (const r of allRecords) {
    byId[r.itemId] = r;
  }

  const dbPayload = {
    meta: {
      source: 'https://lineage2m.plaync.com/price/itemprice/index/?serverid=all&page=1&enchantfrom=0&enchantto=11',
      generatedAt: new Date().toISOString(),
      totalItems: allRecords.length
    },
    items: allRecords,
    byId
  };

  await fs.writeFile(DB_JSON_PATH, JSON.stringify(dbPayload), 'utf8');

  const summary = {
    startedAt,
    finishedAt: new Date().toISOString(),
    elapsedSec: Number(((Date.now() - startMs) / 1000).toFixed(1)),
    totalItems: allRecords.length,
    withDetail: allRecords.filter((r) => r.detail).length,
    withPriceStats: allRecords.filter((r) => r.priceStats).length,
    withServerRank: allRecords.filter((r) => r.serverRank && r.serverRank.length > 0).length,
    failedCount
  };
  await fs.writeFile(SUMMARY_PATH, JSON.stringify(summary, null, 2), 'utf8');
  console.log('DONE:', JSON.stringify(summary, null, 2));
}

main().catch((err) => {
  console.error('FATAL:', err);
  process.exit(1);
});
