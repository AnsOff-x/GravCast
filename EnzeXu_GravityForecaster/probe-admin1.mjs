// Probe the province dataset: structure, unit counts, and whether Natural Earth's country names
// match the names the page's current basemap uses (they must, or "units of country X" cannot resolve).
//
// Run: <node> probe-admin1.mjs
import { mkdir, writeFile, readFile, access } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const rawDir = path.join(here, 'data', 'raw');
await mkdir(rawDir, { recursive: true });

const SOURCES = {
  admin1_10m: 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_1_states_provinces.geojson',
  admin1_50m: 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_1_states_provinces.geojson',
  countries: 'https://raw.githubusercontent.com/datasets/geo-countries/master/data/countries.geojson'
};

async function cached(name, url) {
  const file = path.join(rawDir, name + '.geojson');
  try {
    await access(file);
    return JSON.parse(await readFile(file, 'utf8'));
  } catch {
    process.stdout.write(`  downloading ${name} ... `);
    const r = await fetch(url);
    if (!r.ok) throw new Error(`${name}: HTTP ${r.status}`);
    const text = await r.text();
    await writeFile(file, text);
    console.log(`${(text.length / 1048576).toFixed(1)} MB`);
    return JSON.parse(text);
  }
}

console.log('fetching (cached under data/raw/):');
const a10 = await cached('admin1_10m', SOURCES.admin1_10m);
const a50 = await cached('admin1_50m', SOURCES.admin1_50m);
const countries = await cached('countries', SOURCES.countries);

const pageNames = new Set(countries.features.map((f) => f.properties?.name || f.properties?.ADMIN).filter(Boolean));
console.log(`\npage basemap: ${countries.features.length} features, ${pageNames.size} distinct names`);

for (const [label, fc] of [['admin1 10m', a10], ['admin1 50m', a50]]) {
  const admins = new Set(fc.features.map((f) => f.properties?.admin).filter(Boolean));
  console.log(`\n${label}: ${fc.features.length} units, ${admins.size} distinct countries`);
  if (label === 'admin1 10m') {
    console.log('  property keys: ' + Object.keys(fc.features[0].properties).join(', '));
    const sample = fc.features[0].properties;
    console.log(`  sample: name="${sample.name}" name_en="${sample.name_en}" iso="${sample.iso_3166_2}" admin="${sample.admin}" adm0_a3="${sample.adm0_a3}"`);
    const noIso = fc.features.filter((f) => !f.properties?.iso_3166_2).length;
    console.log(`  units without iso_3166_2: ${noIso}`);
  }
  const missing = [...admins].filter((a) => !pageNames.has(a)).sort();
  console.log(`  country names NOT found in the page basemap (${missing.length}): ${missing.slice(0, 40).join(' | ')}`);
  const unused = [...pageNames].filter((n) => !admins.has(n)).sort();
  console.log(`  page countries with no provinces here (${unused.length}): ${unused.slice(0, 40).join(' | ')}`);
}
