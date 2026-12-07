// Image script: renders/*.png -> figs/<id>.webp + figs/<id>.png, updates guests.json, stamps sw.js VERSION,
// renders the app icons from img/icon.svg and prints a report. Run from the repo root: node tools/process-figs.mjs
import { readdir, readFile, writeFile, stat, unlink, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RENDERS = path.join(ROOT, 'renders');
const FIGS = path.join(ROOT, 'figs');
const GUESTS = path.join(ROOT, 'guests.json');
const SW = path.join(ROOT, 'sw.js');

const SETTINGS = {
  background: [237, 237, 237], // the renders' flat #EDEDED grey
  tolerance: 6, // per channel, either side
  enclosedMinArea: 400, // px in the source render; smaller grey islands are printing, so they stay
  height: 1000, // output height
  padShare: 0.02, // transparent margin round the trimmed fig
  warnUnder: 800, // source renders shorter than this get a warning
  webpQuality: 82,
  pngColours: 256, // palette PNG keeps the fallback small
  pngQuality: 90,
  budgetMB: 30, // whole figs/ folder
  defaults: { group: '', order: 1 }, // empty group = no heading; same order = alphabetical by name
};

const ICONS = [
  { file: 'icons/apple-touch-icon.png', size: 180 },
  { file: 'icons/icon-192.png', size: 192 },
  { file: 'icons/icon-512.png', size: 512 },
];

// Files hashed into the service worker VERSION (with guests.json and every fig).
const SHELL = ['index.html', 'css/app.css', 'js/app.js', 'js/config.js', 'js/reveal.js', 'js/confetti.js',
  'js/attract.js', 'css/attract.css', 'img/demo-fig.svg', 'manifest.webmanifest', 'img/floral-left.webp', 'img/floral-left.png', 'img/floral-right.webp', 'img/floral-right.png', 'img/icon.svg'];

/* ---------- guests.json ---------- */

// "Dan Stoodley.png" -> "dan-stoodley"
function slug(file) {
  return path.basename(file, path.extname(file)).normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

async function readGuests() {
  try {
    return JSON.parse(await readFile(GUESTS, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw new Error(`guests.json is not valid JSON: ${error.message}`);
  }
}

// Keep every owner edit; add new files; drop entries whose render is gone.
function mergeGuests(existing, files, report) {
  const byFile = new Map(existing.map((guest) => [guest.file, guest]));
  const merged = files.map((file) => byFile.get(file) || {
    id: slug(file),
    file,
    name: path.basename(file, '.png'),
    group: SETTINGS.defaults.group,
    order: SETTINGS.defaults.order,
  });
  merged.forEach((guest) => { guest.id = slug(guest.file); });
  report.added = files.filter((file) => !byFile.has(file));
  report.gone = existing.filter((guest) => !files.includes(guest.file)).map((guest) => guest.file);
  return merged;
}

// [[label, files]] for every value of key() shared by more than one guest.
function findDuplicates(guests, key, label) {
  const seen = new Map();
  guests.forEach((guest) => {
    const value = key(guest);
    const entry = seen.get(value) || { label: label(guest), files: [] };
    entry.files.push(guest.file);
    seen.set(value, entry);
  });
  return [...seen.values()].filter((entry) => entry.files.length > 1).map((entry) => [entry.label, entry.files]);
}

/* ---------- background removal ---------- */

function isGrey(data, i) {
  const [r, g, b] = SETTINGS.background;
  const t = SETTINGS.tolerance;
  return data[i + 3] === 0 || (Math.abs(data[i] - r) <= t && Math.abs(data[i + 1] - g) <= t && Math.abs(data[i + 2] - b) <= t);
}

// Label the connected grey regions (4-neighbour). Returns { labels, regions: [{ area, edge }] }.
function greyRegions(data, width, height) {
  const labels = new Int32Array(width * height).fill(-1);
  const regions = [];
  const stack = [];
  for (let start = 0; start < width * height; start += 1) {
    if (labels[start] !== -1 || !isGrey(data, start * 4)) continue;
    const id = regions.length;
    const region = { area: 0, edge: false };
    labels[start] = id;
    stack.push(start);
    while (stack.length) {
      const p = stack.pop();
      const x = p % width;
      const y = (p - x) / width;
      region.area += 1;
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) region.edge = true;
      const next = [x > 0 ? p - 1 : -1, x < width - 1 ? p + 1 : -1, y > 0 ? p - width : -1, y < height - 1 ? p + width : -1];
      next.forEach((n) => {
        if (n >= 0 && labels[n] === -1 && isGrey(data, n * 4)) {
          labels[n] = id;
          stack.push(n);
        }
      });
    }
    regions.push(region);
  }
  return { labels, regions };
}

// Which regions go: everything touching the edge, plus big enclosed gaps unless the guest keeps them.
function removalMask(labels, regions, keepEnclosed) {
  const remove = regions.map((r) => r.edge || (!keepEnclosed && r.area >= SETTINGS.enclosedMinArea));
  const mask = new Uint8Array(labels.length);
  labels.forEach((label, i) => { if (label >= 0 && remove[label]) mask[i] = 1; });
  const enclosed = regions.filter((r, i) => remove[i] && !r.edge).length;
  return { mask, enclosed };
}

// Soften the cut by one pixel: edge pixels are un-mixed from the grey (colour from their solid
// neighbours, alpha from how far they sit between that colour and the grey), so no grey halo is left.
function cutAndSoften(data, width, height, mask) {
  const bg = SETTINGS.background;
  const out = Buffer.from(data);
  const isEdge = new Uint8Array(mask.length);
  for (let p = 0; p < mask.length; p += 1) {
    if (mask[p]) {
      out[p * 4 + 3] = 0;
      continue;
    }
    const x = p % width;
    const y = (p - x) / width;
    if ((x > 0 && mask[p - 1]) || (x < width - 1 && mask[p + 1]) || (y > 0 && mask[p - width]) || (y < height - 1 && mask[p + width])) isEdge[p] = 1;
  }
  for (let p = 0; p < mask.length; p += 1) {
    if (!isEdge[p]) continue;
    const x = p % width;
    const y = (p - x) / width;
    const solid = [0, 0, 0];
    let count = 0;
    for (let dy = -2; dy <= 2; dy += 1) {
      for (let dx = -2; dx <= 2; dx += 1) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        const n = ny * width + nx;
        if (mask[n] || isEdge[n]) continue;
        for (let c = 0; c < 3; c += 1) solid[c] += data[n * 4 + c];
        count += 1;
      }
    }
    const i = p * 4;
    if (!count) {
      out[i + 3] = Math.round(data[i + 3] / 2);
      continue;
    }
    const fg = solid.map((v) => v / count);
    let num = 0;
    let den = 0;
    for (let c = 0; c < 3; c += 1) {
      const spread = fg[c] - bg[c];
      num += (data[i + c] - bg[c]) * spread;
      den += spread * spread;
    }
    const alpha = den < 1 ? 1 : Math.min(1, Math.max(0, num / den));
    for (let c = 0; c < 3; c += 1) out[i + c] = Math.round(fg[c]);
    out[i + 3] = Math.round(alpha * data[i + 3]);
  }
  return out;
}

/* ---------- one fig ---------- */

async function processFig(guest) {
  const source = path.join(RENDERS, guest.file);
  const { data, info } = await sharp(source).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const cornerGrey = isGrey(data, 0);
  const { labels, regions } = greyRegions(data, width, height);
  const { mask, enclosed } = removalMask(labels, regions, guest.keepEnclosed === true);
  const cut = cutAndSoften(data, width, height, mask);

  const trimmed = await sharp(cut, { raw: { width, height, channels: 4 } }).png()
    .toBuffer().then((png) => sharp(png).trim({ threshold: 0 }).toBuffer({ resolveWithObject: true }));
  const pad = Math.round(trimmed.info.height * SETTINGS.padShare);
  const padded = await sharp(trimmed.data)
    .extend({ top: pad, bottom: pad, left: pad, right: pad, background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .toBuffer();
  const sized = sharp(padded).resize({ height: SETTINGS.height, kernel: 'lanczos3' });

  const webp = path.join(FIGS, `${guest.id}.webp`);
  const png = path.join(FIGS, `${guest.id}.png`);
  await sized.clone().webp({ quality: SETTINGS.webpQuality, alphaQuality: 100, effort: 5 }).toFile(webp);
  await sized.clone().png({ palette: true, colours: SETTINGS.pngColours, quality: SETTINGS.pngQuality, compressionLevel: 9 }).toFile(png);
  const [webpSize, pngSize] = await Promise.all([stat(webp), stat(png)]).then((s) => s.map((f) => f.size));
  return { width, height, enclosed, cornerGrey, webpSize, pngSize };
}

/* ---------- icons and service worker ---------- */

async function renderIcons() {
  const svg = await readFile(path.join(ROOT, 'img/icon.svg'));
  await mkdir(path.join(ROOT, 'icons'), { recursive: true });
  await Promise.all(ICONS.map(({ file, size }) => sharp(svg, { density: 300 }).resize(size, size).png().toFile(path.join(ROOT, file))));
}

async function stampVersion(guests) {
  const hash = createHash('sha256');
  const files = [...SHELL, 'guests.json', ...guests.flatMap((g) => [`figs/${g.id}.webp`, `figs/${g.id}.png`])];
  for (const file of files) hash.update(file).update(await readFile(path.join(ROOT, file)));
  const version = hash.digest('hex').slice(0, 12);
  const sw = await readFile(SW, 'utf8');
  const stamped = sw.replace(/^const VERSION = '[^']*';/m, `const VERSION = '${version}';`);
  if (stamped === sw && !sw.includes(`'${version}'`)) throw new Error('sw.js has no "const VERSION = \'...\';" line to stamp');
  await writeFile(SW, stamped);
  return version;
}

async function removeOrphans(guests) {
  const keep = new Set(guests.flatMap((g) => [`${g.id}.webp`, `${g.id}.png`]));
  const files = await readdir(FIGS);
  const orphans = files.filter((f) => /\.(webp|png)$/.test(f) && !keep.has(f));
  await Promise.all(orphans.map((f) => unlink(path.join(FIGS, f))));
  return orphans;
}

/* ---------- report ---------- */

const kb = (bytes) => `${Math.round(bytes / 1024)} KB`;

function printReport(rows, report, version, totalBytes) {
  console.log(`\nFigs: ${rows.length} processed\n`);
  rows.forEach(({ guest, r }) => {
    const notes = [];
    if (r.height < SETTINGS.warnUnder) notes.push(`WARNING source only ${r.height} px tall (under ${SETTINGS.warnUnder})`);
    if (!r.cornerGrey) notes.push('WARNING top-left pixel is not the flat grey: check the background came off');
    if (r.enclosed) notes.push(`${r.enclosed} enclosed grey gap(s) removed`);
    if (guest.keepEnclosed) notes.push('keepEnclosed on');
    console.log(`  ${guest.file.padEnd(28)} ${`${r.width}x${r.height}`.padEnd(10)} webp ${kb(r.webpSize).padStart(7)}  png ${kb(r.pngSize).padStart(7)}  ${notes.join('; ')}`);
  });
  const mb = totalBytes / (1024 * 1024);
  console.log(`\nfigs/ total: ${mb.toFixed(1)} MB${mb > SETTINGS.budgetMB ? `  WARNING over the ${SETTINGS.budgetMB} MB budget` : ''}`);
  if (report.added.length) console.log(`New in guests.json: ${report.added.join(', ')}`);
  if (report.gone.length) console.log(`WARNING renders gone, removed from guests.json: ${report.gone.join(', ')}`);
  if (report.orphans.length) console.log(`Old figs deleted: ${report.orphans.join(', ')}`);
  report.dupNames.forEach(([name, files]) => console.log(`WARNING duplicate display name "${name}": ${files.join(', ')}`));
  report.dupIds.forEach(([id, files]) => console.log(`ERROR two renders make the same id "${id}": ${files.join(', ')} (rename one)`));
  console.log(`sw.js VERSION: ${version}\n`);
}

/* ---------- main ---------- */

async function main() {
  await mkdir(FIGS, { recursive: true });
  const files = (await readdir(RENDERS)).filter((f) => f.toLowerCase().endsWith('.png')).sort((a, b) => a.localeCompare(b, 'en-GB'));
  if (!files.length) throw new Error('No PNG files in renders/');
  const report = {};
  const guests = mergeGuests(await readGuests(), files, report);
  report.dupIds = findDuplicates(guests, (g) => g.id, (g) => g.id);
  if (report.dupIds.length) {
    printReport([], { ...report, orphans: [], dupNames: [] }, '(not stamped)', 0);
    process.exitCode = 1;
    return;
  }
  report.dupNames = findDuplicates(guests, (g) => g.name.trim().toLowerCase(), (g) => g.name.trim());

  const rows = [];
  for (const guest of guests) rows.push({ guest, r: await processFig(guest) });
  await writeFile(GUESTS, `${JSON.stringify(guests, null, 2)}\n`);
  report.orphans = await removeOrphans(guests);
  await renderIcons();
  const version = await stampVersion(guests);
  const totalBytes = rows.reduce((sum, { r }) => sum + r.webpSize + r.pngSize, 0);
  printReport(rows, report, version, totalBytes);
}

main().catch((error) => {
  console.error(`process-figs failed: ${error.message}`);
  process.exitCode = 1;
});
