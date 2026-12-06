// Repair mojibake country names in units-index.json by comparing against units.geojson, which carries the
// correct spellings. Any index key that is not present in the geometry file but has the same ASCII skeleton
// as one that is, is a damaged spelling and gets renamed - plus the unit fields and alias values that point
// at it. Byte-safe: explicit UTF-8 in and out, no shell involved.
//
//   <node> fix-index-encoding.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const indexPath = path.join(here, 'assets', 'units-index.json');
const geoPath = path.join(here, 'assets', 'units.geojson');

const index = JSON.parse(readFileSync(indexPath, 'utf8').replace(/^\uFEFF/, ''));
const geo = JSON.parse(readFileSync(geoPath, 'utf8').replace(/^\uFEFF/, ''));
const geoCountries = [...new Set(geo.features.map((f) => f.properties.country))];

// Pair an index country key with a geometry country name by the unit ids they contain. Ids are ASCII, so
// the pairing is exact even when the name is mangled beyond recognition by a bad encoding round trip.
const geoById = new Map(); // country name -> Set(unit ids)
for (const feature of geo.features) {
  const country = feature.properties.country;
  if (!geoById.has(country)) geoById.set(country, new Set());
  geoById.get(country).add(feature.properties.id);
}

const repairs = new Map(); // broken -> correct
for (const [key, ids] of Object.entries(index.countries)) {
  if (geoCountries.includes(key)) continue;
  const wanted = new Set(ids);
  let best = null;
  let bestOverlap = 0;
  let runnerUp = 0;
  for (const [name, geoIds] of geoById) {
    let shared = 0;
    for (const id of wanted) if (geoIds.has(id)) shared += 1;
    if (shared > bestOverlap) { runnerUp = bestOverlap; bestOverlap = shared; best = name; }
    else if (shared > runnerUp) runnerUp = shared;
  }
  if (best && bestOverlap > 0 && bestOverlap > runnerUp) {
    repairs.set(key, best);
    console.log(`pairing "${key}" with "${best}" by ${bestOverlap} shared unit id(s)`);
  } else {
    console.log(`cannot pair "${key}" (best overlap ${bestOverlap}, runner-up ${runnerUp}) - left alone`);
  }
}

if (!repairs.size) {
  console.log('no damaged country names found; index and geometry agree');
  process.exit(0);
}

let unitFields = 0;
let aliasValues = 0;
for (const [broken, correct] of repairs) {
  index.countries[correct] = index.countries[broken];
  delete index.countries[broken];
  for (const unit of index.units) if (unit.country === broken) { unit.country = correct; unitFields += 1; }
  for (const [from, to] of Object.entries(index.countryAliases || {})) {
    if (to === broken) { index.countryAliases[from] = correct; aliasValues += 1; }
  }
  console.log(`renamed: "${broken}" -> "${correct}" (${index.countries[correct].length} units, ${unitFields} unit field(s), ${aliasValues} alias value(s))`);
}

writeFileSync(indexPath, JSON.stringify(index));
const text = readFileSync(indexPath, 'utf8');
const leftovers = [...repairs.keys()].filter((broken) => text.includes(broken));
console.log(`index countries: ${Object.keys(index.countries).length}, units: ${index.units.length}`);
console.log(leftovers.length ? `STILL PRESENT: ${leftovers.join(', ')}` : 'clean: no damaged name left in the index');
process.exit(leftovers.length ? 1 : 0);
