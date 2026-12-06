// Which preset territory keys actually resolve on the page?
//
// The page's basemap (datasets/geo-countries) uses Natural Earth *short* names ("Macedonia", "Czech
// Republic"), while assets/units-index.json uses NE *admin* names ("North Macedonia", "Czechia"); the
// connector bridges the two with `countryAliases`. A preset is rendered straight by the page, with no
// validation, so a key spelled in the other vocabulary silently paints nothing.
//
//   <node> check-preset-keys.mjs
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const html = readFileSync(path.join(here, 'alt history.html'), 'utf8').replace(/^\uFEFF/, '');
const index = JSON.parse(readFileSync(path.join(here, 'assets', 'units-index.json'), 'utf8').replace(/^\uFEFF/, ''));

// ---- collect every preset, including the ones assigned after the first literal
const presets = {};
const literalStart = html.indexOf('const scenarios');
const open = html.indexOf('{', literalStart);
let depth = 0, close = -1, inString = null;
for (let i = open; i < html.length; i += 1) {
  const ch = html[i];
  if (inString) { if (ch === '\\') { i += 1; continue; } if (ch === inString) inString = null; continue; }
  if (ch === '"' || ch === "'" || ch === '`') { inString = ch; continue; }
  if (ch === '{') depth += 1;
  else if (ch === '}') { depth -= 1; if (depth === 0) { close = i + 1; break; } }
}
Object.assign(presets, vm.runInNewContext(`(${html.slice(open, close)})`));
for (const [id, body] of html.matchAll(/scenarios\.([a-zA-Z_0-9]+)\s*=\s*(\{[\s\S]*?\});\s*(?=scenarios\.|<\/script>|$)/g)) {
  try { presets[id] = vm.runInNewContext(`(${body})`); } catch { /* not a literal */ }
}

// ---- the two vocabularies
const countriesPath = path.join(here, 'data', 'raw', 'countries.geojson');
let pageNames = null;
let adminNames = null;
if (existsSync(countriesPath)) {
  const geo = JSON.parse(readFileSync(countriesPath, 'utf8').replace(/^\uFEFF/, ''));
  pageNames = new Set();
  adminNames = new Set();
  for (const feature of geo.features) {
    for (const key of ['NAME', 'name']) if (feature.properties?.[key]) pageNames.add(String(feature.properties[key]));
    for (const key of ['ADMIN', 'admin']) if (feature.properties?.[key]) adminNames.add(String(feature.properties[key]));
  }
}
const indexNames = new Set(Object.keys(index.countries));
const aliases = index.countryAliases || {};

const pageValid = (key) => (pageNames && pageNames.has(key)) || indexNames.has(key)
  || Object.values(aliases).includes(key);

console.log(`vocabularies: page NAME ${pageNames?.size ?? '?'}, NE admin ${adminNames?.size ?? '?'}, unit index ${indexNames.size}`);
console.log(`aliases bridging them: ${Object.entries(aliases).map(([a, b]) => `${a}->${b}`).join(', ')}\n`);

for (const [id, preset] of Object.entries(presets)) {
  if (!preset?.regions) continue;
  const keys = preset.regions.flatMap((r) => r[2] || []);
  const bad = [...new Set(keys.filter((k) => !pageValid(k)))];
  const spelledAsIndexName = [...new Set(keys.filter((k) => indexNames.has(k) && pageNames && !pageNames.has(k) && !Object.values(aliases).includes(k)))];
  const noUnits = [...new Set(keys.filter((k) => {
    const mapped = aliases[k] || k;
    return !index.countries[mapped] && !indexNames.has(mapped);
  }))];
  console.log(`${id.padEnd(10)} ${String(preset.title).slice(0, 44).padEnd(46)} keys ${String(keys.length).padStart(3)} | unresolvable ${bad.length}${bad.length ? ': ' + bad.join(', ') : ''}`);
  if (spelledAsIndexName.length) console.log(`${' '.repeat(11)}^ spelled with index names (page uses the other form): ${spelledAsIndexName.join(', ')}`);
  if (noUnits.length) console.log(`${' '.repeat(11)}^ no province units either: ${noUnits.join(', ')}`);
}
