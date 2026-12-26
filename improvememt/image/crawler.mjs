import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ICONS_DIR = path.join(__dirname, 'icons');
const JSON_PATH = path.join(__dirname, 'items.json');
const CSV_PATH = path.join(__dirname, 'items.csv');
const SUMMARY_PATH = path.join(__dirname, 'summary.json');

const API_BASE = 'https://api-goats.plaync.com/l2m/v2.0';
const SERVER_ID = 1001; // 대표 월드 (전체 거래 가능 아이템 4,074종 동일)
const HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Referer: 'https://lineage2m.plaync.com/',
  Origin: 'https://lineage2m.plaync.com',
  'Accept-Language': 'ko-KR,ko;q=0.9'
};

const GRADE_CODE = {
  1: { key: 'common', name: '일반' },
  2: { key: 'uncommon', name: '고급' },
  3: { key: 'rare', name: '희귀' },
  4: { key: 'heroic', name: '영웅' },
  5: { key: 'legend', name: '전설' },
  6: { key: 'mythic', name: '신화' }
};

const CHOSUNG = [
  'ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ',
  'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'
];

function extractChosung(text) {
  let out = '';
  for (const ch of String(text || '')) {
    const code = ch.charCodeAt(0);
    if (code >= 0xac00 && code <= 0xd7a3) {
      out += CHOSUNG[Math.floor((code - 0xac00) / 588)];
    } else {
      out += ch;
    }
  }
  return out;
}

function sanitizeFilename(name) {
  return String(name || 'unknown')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchWithRetry(url, asBuffer = false, retries = 3) {
  let lastErr;
  for (let attempt = 1; attempt <= retries; attempt += 1) {
    try {
      const res = await fetch(url, { headers: HEADERS });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      return asBuffer ? Buffer.from(await res.arrayBuffer()) : await res.json();
    } catch (err) {
      lastErr = err;
      await sleep(300 * attempt);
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

function csvEscape(val) {
  const s = String(val ?? '');
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

async function main() {
  const startedAt = new Date().toISOString();
  await fs.mkdir(ICONS_DIR, { recursive: true });

  console.log('[1/3] Fetching category list...');
  const categories = await fetchWithRetry(`${API_BASE}/game/market/category`);

  // Build sub-category targets
  const targets = [];
  for (const cat1 of categories) {
    if (Array.isArray(cat1.child) && cat1.child.length > 0) {
      for (const cat2 of cat1.child) {
        targets.push({
          cat1Id: cat1.id,
          cat1Name: cat1.name,
          cat2Id: cat2.id,
          cat2Name: cat2.name
        });
      }
    } else {
      targets.push({
        cat1Id: cat1.id,
        cat1Name: cat1.name,
        cat2Id: '',
        cat2Name: ''
      });
    }
  }

  console.log(`[2/3] Crawling item metadata across ${targets.length} subcategories...`);
  const itemMap = new Map();
  let pagesFetched = 0;

  const metaTasks = targets.map((t) => async () => {
    const qsBase = new URLSearchParams({
      serverId: String(SERVER_ID),
      sale: 'false',
      fromEnchantLevel: '0',
      toEnchantLevel: '0',
      category1: t.cat1Id,
      size: '30'
    });
    if (t.cat2Id) qsBase.set('category2', t.cat2Id);

    const first = await fetchWithRetry(`${API_BASE}/price/search/item?${qsBase.toString()}&page=1`);
    pagesFetched += 1;

    const collect = (rows) => {
      for (const row of rows || []) {
        if (!row.itemId || itemMap.has(row.itemId)) continue;
        const g = GRADE_CODE[row.grade] || { key: 'common', name: '일반' };
        const safeName = sanitizeFilename(row.itemName);
        const ext = path.extname(new URL(row.image).pathname) || '.png';
        const imageFile = `icons/${row.itemId}_${safeName}${ext}`;
        itemMap.set(row.itemId, {
          itemId: row.itemId,
          itemName: row.itemName,
          nameChosung: extractChosung(row.itemName),
          gradeId: row.grade,
          grade: g.key,
          gradeName: g.name,
          category: t.cat1Name,
          subCategory: t.cat2Name,
          imageFile,
          imageHash: '',
          sourceImageUrl: row.image || ''
        });
      }
    };

    collect(first.contents);
    const lastPage = first.pagination?.lastPage || 1;

    for (let page = 2; page <= lastPage; page += 1) {
      await sleep(60);
      const data = await fetchWithRetry(
        `${API_BASE}/price/search/item?${qsBase.toString()}&page=${page}`
      );
      pagesFetched += 1;
      collect(data.contents);
    }
  });

  await runPool(metaTasks, 4);

  // Safety sweep without category filter to ensure 100% of items (even uncategorized) are captured
  const allFirst = await fetchWithRetry(
    `${API_BASE}/price/search/item?serverId=${SERVER_ID}&sale=false&fromEnchantLevel=0&toEnchantLevel=0&size=30&page=1`
  );
  const expectedTotal = allFirst.pagination?.total || 0;
  console.log(`Subcategory crawl complete: ${itemMap.size} unique items (API total: ${expectedTotal}, pages: ${pagesFetched})`);

  if (itemMap.size < expectedTotal) {
    console.log('Running fallback sweep to capture remaining uncategorized items...');
    const allLast = allFirst.pagination?.lastPage || 1;
    const sweepTasks = [];
    for (let page = 1; page <= allLast; page += 1) {
      sweepTasks.push(async () => {
        const data =
          page === 1
            ? allFirst
            : await fetchWithRetry(
                `${API_BASE}/price/search/item?serverId=${SERVER_ID}&sale=false&fromEnchantLevel=0&toEnchantLevel=0&size=30&page=${page}`
              );
        for (const row of data.contents || []) {
          if (!row.itemId || itemMap.has(row.itemId)) continue;
          const g = GRADE_CODE[row.grade] || { key: 'common', name: '일반' };
          const safeName = sanitizeFilename(row.itemName);
          const ext = path.extname(new URL(row.image).pathname) || '.png';
          itemMap.set(row.itemId, {
            itemId: row.itemId,
            itemName: row.itemName,
            nameChosung: extractChosung(row.itemName),
            gradeId: row.grade,
            grade: g.key,
            gradeName: g.name,
            category: '기타',
            subCategory: '',
            imageFile: `icons/${row.itemId}_${safeName}${ext}`,
            imageHash: '',
            sourceImageUrl: row.image || ''
          });
        }
      });
    }
    await runPool(sweepTasks, 4);
    console.log(`After fallback sweep: ${itemMap.size} unique items`);
  }

  const items = [...itemMap.values()].sort((a, b) => b.gradeId - a.gradeId || a.itemId - b.itemId);

  // Deduplicate CDN downloads by unique image URL
  const uniqueUrls = [...new Set(items.map((i) => i.sourceImageUrl).filter(Boolean))];
  console.log(`[3/3] Downloading ${uniqueUrls.length} unique CDN icons for ${items.length} items...`);

  const urlBufferCache = new Map();
  let downloadedUnique = 0;
  let failedUrls = 0;

  const dlTasks = uniqueUrls.map((url) => async () => {
    try {
      const buf = await fetchWithRetry(url, true, 3);
      const hash = crypto.createHash('sha256').update(buf).digest('hex');
      urlBufferCache.set(url, { buf, hash });
      downloadedUnique += 1;
      if (downloadedUnique % 250 === 0 || downloadedUnique === uniqueUrls.length) {
        console.log(`  CDN icons fetched: ${downloadedUnique} / ${uniqueUrls.length}`);
      }
    } catch (err) {
      failedUrls += 1;
      console.error(`  Failed icon URL: ${url} (${err.message})`);
    }
  });

  await runPool(dlTasks, 10);

  // Write matched image files to E:\BOSS TIME\improvememt\image\icons\
  let filesWritten = 0;
  const writeTasks = items.map((item) => async () => {
    const cached = urlBufferCache.get(item.sourceImageUrl);
    if (!cached) return;
    item.imageHash = cached.hash;
    const dest = path.join(__dirname, item.imageFile);
    await fs.writeFile(dest, cached.buf);
    filesWritten += 1;
  });

  await runPool(writeTasks, 16);

  // Save items.json
  await fs.writeFile(JSON_PATH, JSON.stringify(items, null, 2), 'utf8');

  // Save items.csv (UTF-8 BOM for Excel)
  const csvHeader = [
    'itemId',
    'itemName',
    'nameChosung',
    'grade',
    'gradeName',
    'category',
    'subCategory',
    'imageFile',
    'imageHash',
    'sourceImageUrl'
  ].join(',');
  const csvRows = items.map((it) =>
    [
      it.itemId,
      it.itemName,
      it.nameChosung,
      it.grade,
      it.gradeName,
      it.category,
      it.subCategory,
      it.imageFile,
      it.imageHash,
      it.sourceImageUrl
    ]
      .map(csvEscape)
      .join(',')
  );
  await fs.writeFile(CSV_PATH, '\uFEFF' + [csvHeader, ...csvRows].join('\r\n'), 'utf8');

  const summary = {
    startedAt,
    finishedAt: new Date().toISOString(),
    sourceUrl: 'https://lineage2m.plaync.com/price/itemprice/index/?serverid=all&page=1&enchantfrom=0&enchantto=11',
    totalItems: items.length,
    uniqueCdnIcons: uniqueUrls.length,
    downloadedUniqueIcons: downloadedUnique,
    failedIconUrls: failedUrls,
    filesWritten
  };
  await fs.writeFile(SUMMARY_PATH, JSON.stringify(summary, null, 2), 'utf8');
  console.log('DONE:', JSON.stringify(summary, null, 2));
}

main().catch((err) => {
  console.error('FATAL:', err);
  process.exit(1);
});
