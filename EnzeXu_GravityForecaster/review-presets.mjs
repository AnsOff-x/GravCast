// Review the built-in presets in alt history.html: are their territories plausible and contiguous?
//
//   <node> review-presets.mjs
//
// Extracts the `const scenarios={...}` literal from the page, checks each sphere's country keys against
// Natural Earth's names, and tests contiguity with a coarse grid: two countries count as neighbours when
// their polygons occupy the same 0.2-degree cell block or an adjacent one. That is a sanity check, not a
// topological proof - islands and straits can read as "apart", which is why the report names the pieces.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const html = readFileSync(path.join(here, 'alt history.html'), 'utf8').replace(/^\uFEFF/, '');

// ---------------------------------------------------------------- extract the preset literal
const marker = html.indexOf('const scenarios');
const open = html.indexOf('{', marker);
let depth = 0;
let close = -1;
let inString = null;
for (let i = open; i < html.length; i += 1) {
  const ch = html[i];
  if (inString) {
    if (ch === '\\') { i += 1; continue; }
    if (ch === inString) inString = null;
    continue;
  }
  if (ch === '"' || ch === "'" || ch === '`') { inString = ch; continue; }
  if (ch === '{') depth += 1;
  else if (ch === '}') {
    depth -= 1;
    if (depth === 0) { close = i + 1; break; }
  }
}
if (close < 0) { console.error('could not find the end of the scenarios literal'); process.exit(1); }
const presets = vm.runInNewContext(`(${html.slice(open, close)})`);

// ---------------------------------------------------------------- reference data
const countriesPath = path.join(here, 'data', 'raw', 'countries.geojson');
const unitsIndexPath = path.join(here, 'assets', 'units-index.json');
const known = new Set();
if (existsSync(unitsIndexPath)) {
  const index = JSON.parse(readFileSync(unitsIndexPath, 'utf8').replace(/^\uFEFF/, ''));
  for (const name of Object.keys(index.countries)) known.add(name.toLowerCase());
  for (const [from, to] of Object.entries(index.countryAliases || {})) { known.add(from.toLowerCase()); known.add(to.toLowerCase()); }
}

const CELL = 0.2;
let adjacency = null;
if (existsSync(countriesPath)) {
  const geo = JSON.parse(readFileSync(countriesPath, 'utf8').replace(/^\uFEFF/, ''));
  const cellsByCountry = new Map();
  const walk = (coords, visit) => {
    if (typeof coords[0] === 'number') { visit(coords[0], coords[1]); return; }
    for (const part of coords) walk(part, visit);
  };
  for (const feature of geo.features) {
    const name = feature.properties?.ADMIN || feature.properties?.name || feature.properties?.NAME;
    if (!name) continue;
    const cells = new Set();
    walk(feature.geometry.coordinates, (lon, lat) => {
      cells.add(`${Math.round(lon / CELL)},${Math.round(lat / CELL)}`);
    });
    cellsByCountry.set(name, cells);
    known.add(String(name).toLowerCase());
  }
  adjacency = new Map();
  const names = [...cellsByCountry.keys()];
  for (const a of names) {
    const near = new Set();
    for (const [b, cells] of cellsByCountry) {
      if (a === b) continue;
      let touching = false;
      for (const cell of cellsByCountry.get(a)) {
        const [cx, cy] = cell.split(',').map(Number);
        for (let dx = -1; dx <= 1 && !touching; dx += 1) {
          for (let dy = -1; dy <= 1 && !touching; dy += 1) {
            if (cells.has(`${cx + dx},${cy + dy}`)) touching = true;
          }
        }
        if (touching) break;
      }
      if (touching) near.add(b);
    }
    adjacency.set(a, near);
  }
}

const lines = [];
const say = (s = '') => { lines.push(s); console.log(s); };

say(`# Built-in preset review`);
say();
say(`Presets found: ${Object.keys(presets).length}. Contiguity uses a ${CELL}-degree grid over Natural Earth`);
say(`admin-0 polygons (${adjacency ? `${adjacency.size} countries` : 'data missing'}), so a sphere listed as`);
say(`"one piece" really does touch; island groups may legitimately read as separate.`);
say();

for (const [id, s] of Object.entries(presets)) {
  say(`## ${id} - ${s.title ?? '(untitled)'}`);
  say();
  say(`years ${s.start}-${s.end} - ${s.regions?.length ?? 0} spheres, ${s.events?.length ?? 0} events`);
  if (s.desc) say(`> ${s.desc}`);
  say();
  for (const region of s.regions ?? []) {
    const [label, fill, countries = [], extent = '', changes = []] = region;
    const unknown = countries.filter((c) => !known.has(String(c).toLowerCase()));
    const set = new Set(countries);
    let pieces = [];
    if (adjacency) {
      const unseen = new Set(countries);
      while (unseen.size) {
        const start = [...unseen][0];
        const stack = [start];
        const piece = [];
        unseen.delete(start);
        while (stack.length) {
          const current = stack.pop();
          piece.push(current);
          for (const neighbour of adjacency.get(current) || []) {
            if (unseen.has(neighbour)) { unseen.delete(neighbour); stack.push(neighbour); }
          }
        }
        pieces.push(piece);
      }
    }
    const years = changes.length ? changes.map((c) => `${c[0]}-${c[1]} ${c[2]}`).join(' | ') : label;
    say(`- **${label}** (${fill}) ${countries.length} keys${set.size !== countries.length ? ` (${countries.length - set.size} duplicates)` : ''}`);
    say(`  - name: ${years}`);
    say(`  - keys: ${countries.join(', ')}`);
    if (extent) say(`  - extent: ${extent}`);
    if (unknown.length) say(`  - **unknown keys: ${unknown.join(', ')}**`);
    if (adjacency && pieces.length > 1) {
      say(`  - **${pieces.length} separate pieces**: ${pieces.map((p) => `[${p.join(', ')}]`).join(' ')}`);
    }
  }
  for (const event of s.events ?? []) {
    const [year, label, description, transfers = []] = event;
    say(`- event ${year}: ${label} - ${transfers.length} transfer(s) - ${String(description ?? '').slice(0, 120)}`);
  }
  say();
}

writeFileSync(path.join(here, 'PRESET-REVIEW.md'), lines.join('\n'));
console.log(`wrote PRESET-REVIEW.md`);
