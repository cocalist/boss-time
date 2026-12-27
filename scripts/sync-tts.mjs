import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const OUT_FILE = path.resolve(ROOT, 'src', 'data', 'ttsManifest.json');

const FOLDERS = {
  name: {
    0: 'BOSS NAME TTS_0_10',
    25: 'BOSS NAME TTS_25_10',
    50: 'BOSS NAME TTS_50_10'
  },
  appear: {
    0: 'BOSS APPEAR_0_10',
    25: 'BOSS APPEAR_25_10',
    50: 'BOSS APPEAR_50_10'
  }
};

function normalizeKey(str) {
  return String(str || '')
    .replace(/[_\s]+/g, '')
    .trim()
    .toLowerCase();
}

function parseLabelFromFilename(filename) {
  const base = filename.replace(/\.mp3$/i, '');
  const isDup = /_\d+$/.test(base) && !/\+10$/.test(base);
  const cleaned = base
    .replace(/^\d+_/, '')
    .replace(/_\+(?:0|25|50)_\+10(?:_\d+)?$/, '');
  return { key: normalizeKey(cleaned), isDup };
}

const manifest = {
  folders: FOLDERS,
  name: { 0: {}, 25: {}, 50: {} },
  appear: { 0: {}, 25: {}, 50: {} }
};

for (const kind of ['name', 'appear']) {
  for (const speed of [0, 25, 50]) {
    const folderName = FOLDERS[kind][speed];
    const dir = path.resolve(ROOT, folderName);
    if (!fs.existsSync(dir)) {
      console.warn(`Missing folder: ${dir}`);
      continue;
    }
    const files = fs
      .readdirSync(dir)
      .filter((f) => /\.mp3$/i.test(f))
      .sort((a, b) => a.localeCompare(b, 'ko'));

    for (const file of files) {
      const { key, isDup } = parseLabelFromFilename(file);
      if (!key) continue;
      // Prefer canonical non-_1 duplicate file
      if (!manifest[kind][speed][key] || !isDup) {
        if (!manifest[kind][speed][key] || (!isDup && /_1\.mp3$/i.test(manifest[kind][speed][key]))) {
          manifest[kind][speed][key] = file;
        }
      }
    }
    console.log(
      `${kind}[${speed}] (${folderName}): ${Object.keys(manifest[kind][speed]).length} unique clips`
    );
  }
}

fs.writeFileSync(OUT_FILE, JSON.stringify(manifest), 'utf8');
console.log(`Wrote ${OUT_FILE} (${fs.statSync(OUT_FILE).size} bytes)`);
