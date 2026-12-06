// Build province-level territory units from Natural Earth admin-1 (10m).
//
// Produces, in --out:
//   units.geojson        drawable geometry, properties stripped to {id, name, country}
//   units-index.json     { id, name, country, lat, lon } per unit + country -> [ids] + name aliases
//
// Geometry is Douglas-Peucker simplified and coordinate-rounded, with the tolerance chosen as the
// FINEST one whose output still fits --target-mb, so the page can swap one URL and nothing else.
//
//   <node> build-units.mjs [--target-mb 4] [--round 3] [--out <dir>]
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const argOf = (flag, dflt) => {
  const i = args.indexOf(flag);
  return i >= 0 && args[i + 1] ? Number(args[i + 1]) : dflt;
};
const TARGET_MB = argOf('--target-mb', 4);
const ROUND = argOf('--round', 3);
const OUT = (() => {
  const i = args.indexOf('--out');
  return i >= 0 && args[i + 1] ? args[i + 1] : path.join(here, 'data', 'units');
})();

// Natural Earth admin names -> the names the page's basemap uses (from probe-admin1.mjs).
const COUNTRY_ALIASES = {
  'Cape Verde': 'Cabo Verde',
  'Czech Republic': 'Czechia',
  'Guinea Bissau': 'Guinea-Bissau',
  'Macau S.A.R': 'Macao S.A.R',
  Macedonia: 'North Macedonia',
  'S. Sudan': 'South Sudan',
  // Two uses of this table: at build time it maps a Natural Earth admin name to the name stored in the
  // index, and at runtime the connector maps the page's basemap name to that same index name. Natural
  // Earth already spells this one with diacritics, so the entry only serves the runtime direction - and
  // its value must stay properly encoded UTF-8 (a bad PowerShell round trip once mangled it into GBK
  // mojibake, which shipped a garbled country name to the model; see fix-index-encoding.mjs).
  'Sao Tome and Principe': 'São Tomé and Principe',
  'Spratly Is.': 'Spratly Islands',
  Swaziland: 'eSwatini',
  'Gaza Strip': 'Palestine',
  'West Bank': 'Palestine'
};

/* ---------------------------------------------------------------- simplification */

function ringArea(ring) {
  let area = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    area += (ring[j][0] * ring[i][1]) - (ring[i][0] * ring[j][1]);
  }
  return Math.abs(area / 2);
}

function pointSegmentDistance(p, a, b) {
  let x = a[0];
  let y = a[1];
  let dx = b[0] - x;
  let dy = b[1] - y;
  if (dx !== 0 || dy !== 0) {
    const t = ((p[0] - x) * dx + (p[1] - y) * dy) / (dx * dx + dy * dy);
    if (t > 1) { x = b[0]; y = b[1]; }
    else if (t > 0) { x += dx * t; y += dy * t; }
  }
  return Math.hypot(p[0] - x, p[1] - y);
}

function douglasPeucker(points, tolerance) {
  if (points.length <= 2) return points;
  let maxDist = 0;
  let index = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const d = pointSegmentDistance(points[i], points[0], points[points.length - 1]);
    if (d > maxDist) { maxDist = d; index = i; }
  }
  if (maxDist <= tolerance) return [points[0], points[points.length - 1]];
  const left = douglasPeucker(points.slice(0, index + 1), tolerance);
  const right = douglasPeucker(points.slice(index), tolerance);
  return left.slice(0, -1).concat(right);
}

const roundCoord = (v) => Number(v.toFixed(ROUND));

function simplifyRing(ring, tolerance) {
  if (ring.length <= 4) return ring.map(([x, y]) => [roundCoord(x), roundCoord(y)]);
  const simplified = douglasPeucker(ring, tolerance);
  const closed = simplified[0][0] === simplified[simplified.length - 1][0] &&
    simplified[0][1] === simplified[simplified.length - 1][1]
    ? simplified
    : simplified.concat([simplified[0]]);
  if (closed.length < 4) {
    const first = ring[0];
    const far = ring.reduce((best, p) =>
      Math.hypot(p[0] - first[0], p[1] - first[1]) > Math.hypot(best[0] - first[0], best[1] - first[1]) ? p : best, ring[1]);
    const out = [first, far, first];
    return out.map(([x, y]) => [roundCoord(x), roundCoord(y)]);
  }
  return closed.map(([x, y]) => [roundCoord(x), roundCoord(y)]);
}

const toPolygons = (geometry) =>
  geometry.type === 'Polygon' ? [geometry.coordinates] : (geometry.coordinates || []);

// Keep every province's largest polygon; keep other polygons only if they are not tiny islets.
const MIN_EXTRA_POLYGON_AREA = 0.01; // square degrees, roughly 120 km2 at the equator

function simplifyPolygons(polygons, tolerance) {
  const kept = [];
  for (const polygon of polygons) {
    const outer = polygon[0];
    if (!outer || outer.length < 4) continue;
    kept.push({ outer, area: ringArea(outer) });
  }
  if (!kept.length) return null;
  kept.sort((a, b) => b.area - a.area);
  const result = [];
  for (const [index, poly] of kept.entries()) {
    if (index > 0 && poly.area < MIN_EXTRA_POLYGON_AREA) continue;
    result.push([simplifyRing(poly.outer, tolerance)]);
  }
  if (!result.length) return null;
  return result.length === 1
    ? { type: 'Polygon', coordinates: result[0] }
    : { type: 'MultiPolygon', coordinates: result };
}

/* ---------------------------------------------------------------- build */

const raw = JSON.parse(await readFile(path.join(here, 'data', 'raw', 'admin1_10m.geojson'), 'utf8'));
console.log(`source: ${raw.features.length} admin-1 units`);

// Natural Earth splits some provinces into several features (mainland plus islands, or true duplicates),
// so group by id: one province = one unit = one MultiPolygon, which keeps ids unique for the page and
// the model. Reporting the merge count makes a regression here visible.
const byId = new Map();
let mergedFeatures = 0;
for (const feature of raw.features) {
  const p = feature.properties || {};
  const id = (p.iso_3166_2 || '').trim();
  if (!id || !feature.geometry) continue;
  const country = COUNTRY_ALIASES[p.admin] || p.admin;
  const polygons = toPolygons(feature.geometry);
  const existing = byId.get(id);
  if (existing) {
    existing.polygons.push(...polygons);
    mergedFeatures += 1;
  } else {
    byId.set(id, {
      id,
      name: (p.name_en || p.name || id).trim(),
      country,
      neCountry: p.admin,
      lat: Number(p.latitude ?? 0),
      lon: Number(p.longitude ?? 0),
      polygons
    });
  }
}
const units = [...byId.values()];
console.log(`usable units: ${units.length} (merged ${mergedFeatures} extra feature(s) that shared an id)`);

const bytes = (text) => Buffer.byteLength(text, 'utf8') / 1048576;
const TOLERANCES = [0, 0.001, 0.002, 0.005, 0.01, 0.02, 0.04];

console.log('\ntolerance sweep (lower = finer geometry):');
let chosen = null;
for (const tolerance of TOLERANCES) {
  const features = [];
  for (const unit of units) {
    const geometry = simplifyPolygons(unit.polygons, tolerance);
    if (!geometry) continue;
    features.push({
      type: 'Feature',
      properties: { id: unit.id, name: unit.name, country: unit.country },
      geometry
    });
  }
  const text = JSON.stringify({ type: 'FeatureCollection', features });
  const mb = bytes(text);
  console.log(`  tol ${String(tolerance).padEnd(6)} ${features.length} units  ${mb.toFixed(2)} MB`);
  if (mb <= TARGET_MB) {
    chosen = { tolerance, features, text, mb }; // finest tolerance that still fits
    break;
  }
}
if (!chosen) {
  const features = units.map((u) => ({
    type: 'Feature',
    properties: { id: u.id, name: u.name, country: u.country },
    geometry: { type: 'Point', coordinates: [roundCoord(u.lon), roundCoord(u.lat)] }
  }));
  chosen = { tolerance: null, features, text: JSON.stringify({ type: 'FeatureCollection', features }), mb: 0 };
  console.log('  target not reachable by simplification; fell back to centroids only');
}

await mkdir(OUT, { recursive: true });
await writeFile(path.join(OUT, 'units.geojson'), chosen.text);

const byCountry = new Map();
for (const unit of units) {
  if (!byCountry.has(unit.country)) byCountry.set(unit.country, []);
  byCountry.get(unit.country).push(unit.id);
}
const index = {
  generatedFrom: 'natural-earth ne_10m_admin_1_states_provinces',
  tolerance: chosen.tolerance,
  rounding: ROUND,
  count: units.length,
  countryAliases: COUNTRY_ALIASES,
  countries: Object.fromEntries([...byCountry.entries()].sort((a, b) => a[0].localeCompare(b[0]))),
  units: units.map((u) => ({ id: u.id, name: u.name, country: u.country, lat: roundCoord(u.lat), lon: roundCoord(u.lon) }))
};
await writeFile(path.join(OUT, 'units-index.json'), JSON.stringify(index));

console.log(`\nwritten to ${OUT}`);
console.log(`  units.geojson      ${chosen.mb.toFixed(2)} MB  (tolerance ${chosen.tolerance}, ${chosen.features.length} units)`);
console.log(`  units-index.json   ${bytes(JSON.stringify(index)).toFixed(2)} MB  (${units.length} units, ${byCountry.size} countries)`);

const examples = ['China', 'Germany', 'Turkey', 'United States of America', 'France'];
console.log('\nsample granularity:');
for (const name of examples) {
  const list = byCountry.get(name);
  console.log(`  ${name.padEnd(26)} ${list ? list.length + ' provinces  e.g. ' + list.slice(0, 3).join(', ') : '(no units)'}`);
}
