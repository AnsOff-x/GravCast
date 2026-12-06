# Page task: draw contested territories as two-colour hatching

## Why

The Chinese warlord question produced `Territory CN-SN is claimed by both "Zhili Clique" and
"Communist Base Areas" at the start year` - which is historically right (Shaanxi *was* contested) but
the old contract rejected it. Contested territory is now legal and reported separately, so the map can
show it the way paper atlases do: **diagonal stripes mixing the claimants' colours**.

## What the connector now returns

```json
{
  "scenario": { "...": "unchanged shape" },
  "colourReport": { "contested": 1, "...": "as before" },
  "warnings": ["CN-SN is claimed by Zhili Clique and Communist Base Areas at the start year, so it is a contested territory."],
  "contested": { "CN-SN": ["Zhili Clique", "Communist Base Areas"] }
}
```

- `contested` is new and optional. Keys are territory keys exactly as they appear in `regions[i][2]`
  (a country name in country mode, a unit id like `CN-SN` in province mode). Values are 2-3 sphere
  labels, in claim order.
- A territory may now be claimed by up to 3 spheres. **4 or more is still rejected.**
- `scenario` itself is unchanged, so nothing breaks if the page ignores `contested`.

## Current behaviour (acceptable fallback)

`buildTerritoryIndex()` writes one owner per key, so the **last** claimant in `regions` order wins and
the unit is drawn in that sphere's colour. The connector's `territoryAt()` replay does the same, so the
validator and the page agree. Until hatching lands, the only trace of the contest is the warning text -
which is why this task exists.

## Requested rendering

1. **Striped fill.** For every key in `contested`, fill that polygon with 45-degree stripes of its
   claimants' fills instead of a flat colour.

   Simplest route that avoids touching `ownerAt()` at all:

   ```js
   // after the layer for year y is added
   for (const [key, labels] of Object.entries(data.contested || {})) {
     const spheres = labels.map((l) => scenario.regions.findIndex((r) => r[0] === l)).filter((i) => i >= 0);
     if (spheres.length < 2) continue;
     const fills = spheres.map((i) => scenario.regions[i][1]);
     const id = patternFor(fills);            // creates <pattern> in <defs> once per colour combination
     const path = layerFor(key)?.getElement?.() || layerFor(key)?._path;
     if (path) { path.setAttribute('fill', `url(#${id})`); path.setAttribute('fill-opacity', '1'); }
   }
   ```

   `patternFor(fills)` builds, in one `<defs>` SVG element:

   ```html
   <pattern id="contested-0" width="12" height="12" patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)">
     <rect width="12" height="12" fill="COLOUR_A"/>
     <rect width="6" height="12" fill="COLOUR_B"/>
   </pattern>
   ```

   Three claimants: three 4px bands. `patternUnits="userSpaceOnUse"` keeps the stripes a constant screen
   width while zooming - do not use the default `objectBoundingBox` or the stripes will stretch with the
   polygon.

2. **Legend.** Show contested entries with the same striped swatch (inline SVG or a CSS
   `repeating-linear-gradient(45deg, A 0 6px, B 6px 12px)`), plus the claimant names, so a reader can
   tell "shared" from "one owner".

3. **Nothing else changes.** The claimants' own fills already satisfy the adjacency rule: the connector
   treats two spheres holding provinces of the same country as neighbours, so their colours differ by
   ΔE >= 20 and the stripes stay distinguishable. Do not re-solve colours for contested units.

## Acceptance

Add to `acceptance-page-functions.mjs`-style checks (or the browser DevTools runbook):

- A fixture with `contested: { "HU-BU": ["Rumelia", "Danubian Union"] }` and both spheres present:
  `regionIndexFor('HU-BU', y)` still returns one index (unchanged), and the contested path is found
  (both labels resolve to sphere indices).
- `contested` missing from a response -> the page renders exactly as before (no stripes, no errors).
- A contest resolved by a later event (a transfer sets a single owner) -> the stripe must disappear for
  years at or after that event, because the claimant set comes from `contested` **and** the year. If
  that is awkward, keep it simple: stripes only when the unit is contested at the displayed year, which
  the page can test by checking whether more than one claimant maps to that unit at that year.

## Out of scope

- Contested territory in the *timeline replay* (a unit contested only during some years) is not modelled
  yet; `contested` describes the state at `start`. If the model wants a contest that begins later, it
  must express it as a transfer into a second sphere - a contract change to design later if it comes up.
