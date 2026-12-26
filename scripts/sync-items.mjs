import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DETAIL_DB_PATH = path.join(ROOT, 'improvememt', 'image data', 'items_detail_db.json');
const SOURCE_ICONS_ROOT = path.join(ROOT, 'improvememt', 'image');
const PUBLIC_ICONS_DIR = path.join(ROOT, 'public', 'item-icons');
const OUTPUT_CATALOG_JSON = path.join(ROOT, 'src', 'data', 'itemsCatalog.json');

const CDN_PREFIX = 'https://assets.playnccdn.com/gamedata/powerbook/l2m/icon/Icon_128/Item/';

function compactPrice(p) {
  if (!p) return null;
  const pack = (obj) =>
    obj && obj.unitPrice != null
      ? [Math.round(obj.unitPrice), obj.serverName || '', obj.world ? 1 : 0]
      : null;
  const now = pack(p.now);
  const min = pack(p.min);
  const max = pack(p.max);
  const last = pack(p.last);
  const avg = p.avg && p.avg.unitPrice != null ? Math.round(p.avg.unitPrice) : null;
  if (!now && !min && !max && !last && avg == null) return null;
  return { now, min, max, last, avg };
}

function compactRank(list) {
  if (!Array.isArray(list) || list.length === 0) return [];
  return list
    .slice(0, 10)
    .map((r) => [r.serverName || '', Math.round(r.unitPrice || 0), r.world ? 1 : 0]);
}

function compactOptions(opts) {
  if (!Array.isArray(opts) || opts.length === 0) return [];
  return opts.map((o) => {
    const arr = [o.name || ''];
    if (o.origin || o.description) arr.push(o.origin || '');
    if (o.description) arr.push(o.description);
    return arr;
  });
}

async function main() {
  const raw = JSON.parse(await fs.readFile(DETAIL_DB_PATH, 'utf8'));
  const records = raw.items || [];

  await fs.mkdir(PUBLIC_ICONS_DIR, { recursive: true });

  // Deduplicate by itemName + grade (keep first/richest record)
  const seenNameGrade = new Map();
  for (const r of records) {
    const key = `${r.itemName}|${r.grade}`;
    const prev = seenNameGrade.get(key);
    if (!prev || ((r.serverRank?.length || 0) > (prev.serverRank?.length || 0))) {
      seenNameGrade.set(key, r);
    }
  }

  const deduped = [...seenNameGrade.values()].sort(
    (a, b) => (b.gradeId || 0) - (a.gradeId || 0) || a.itemId - b.itemId
  );

  // Copy unique 1,805 PNG icons into public/item-icons/{hash12}.png
  const copiedHashes = new Set();
  for (const r of deduped) {
    if (!r.imageHash || !r.imageFile) continue;
    const hash12 = r.imageHash.slice(0, 12);
    if (copiedHashes.has(hash12)) continue;
    copiedHashes.add(hash12);
    const src = path.join(SOURCE_ICONS_ROOT, r.imageFile);
    const dest = path.join(PUBLIC_ICONS_DIR, `${hash12}.png`);
    await fs.copyFile(src, dest);
  }

  // Build compact catalog JSON
  const catalog = deduped.map((r) => {
    const d = r.detail || {};
    const flags =
      (d.storable ? 1 : 0) |
      (d.tradable ? 2 : 0) |
      (d.tradableWorld ? 4 : 0) |
      (d.enchantable ? 8 : 0);

    const cdnUrl = r.sourceImageUrl || '';
    const cdnRel = cdnUrl.startsWith(CDN_PREFIX) ? cdnUrl.slice(CDN_PREFIX.length) : cdnUrl;

    return {
      id: r.itemId,
      n: r.itemName,
      c: r.nameChosung || '',
      g: r.grade || 'common',
      gn: r.gradeName || '일반',
      cat: r.subCategory || r.category || '',
      ic: r.imageHash ? `${r.imageHash.slice(0, 12)}.png` : '',
      cdn: cdnRel,
      d: [
        d.safeEnchantLevel ?? 0,
        flags,
        d.collectionCount ?? 0,
        d.material || '',
        d.weight ? Math.round(d.weight / 10000) : 0,
        d.description || '',
        compactOptions(d.options)
      ],
      p: compactPrice(r.priceStats),
      r: compactRank(r.serverRank)
    };
  });

  await fs.writeFile(OUTPUT_CATALOG_JSON, JSON.stringify(catalog), 'utf8');
  const st = await fs.stat(OUTPUT_CATALOG_JSON);
  console.log(
    `SYNC DONE: ${catalog.length} unique items | ${copiedHashes.size} unique icons copied | itemsCatalog.json = ${(st.size / 1048576).toFixed(2)} MB`
  );
}

main().catch((err) => {
  console.error('SYNC ERROR:', err);
  process.exit(1);
});
