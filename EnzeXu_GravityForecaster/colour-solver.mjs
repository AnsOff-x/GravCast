// R7 adjacency clash resolution for the Alternate History Visualizer prototype.
//
// Rules implemented (see the skill's references/colour-engine.md):
//   R8  a polity's representative colour is a pin and is tried first
//   R7  two *adjacent* polities must differ - exact hex inequality AND a perceptual
//       (CIEDE2000) distance floor
//   R13 every fill comes from the extracted Civilization VI palette
//   R14 jerseys of the same Civ VI colour set are the preferred clash dial
//
// The clash ladder, in order:
//   1. keep the requested fill (pin)
//   2. another jersey of the same Civ VI colour set
//   3. another Civ VI palette fill whose hue is closest to the requested one
//   4. a derived tint/shade of the requested fill (recorded as a deviation from R13)

export const MIN_DELTA_E = 20;

/* ------------------------------------------------------------------ colour maths */

function hexToRgb(hex) {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

function rgbToLab([r, g, b]) {
  const lin = (c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const [R, G, B] = [lin(r), lin(g), lin(b)];
  const x = (R * 0.4124564 + G * 0.3575761 + B * 0.1804375) / 0.95047;
  const y = R * 0.2126729 + G * 0.7151522 + B * 0.0721750;
  const z = (R * 0.0193339 + G * 0.1191920 + B * 0.9503041) / 1.08883;
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const [fx, fy, fz] = [f(x), f(y), f(z)];
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

const labCache = new Map();
export function labOf(hex) {
  const key = hex.toUpperCase();
  if (!labCache.has(key)) labCache.set(key, rgbToLab(hexToRgb(key)));
  return labCache.get(key);
}

// CIEDE2000. Good enough for a 28-colour palette and stable across runs.
export function deltaE(hexA, hexB) {
  const [L1, a1, b1] = labOf(hexA);
  const [L2, a2, b2] = labOf(hexB);
  const kL = 1, kC = 1, kH = 1;
  const C1 = Math.hypot(a1, b1), C2 = Math.hypot(a2, b2);
  const Cbar = (C1 + C2) / 2;
  const G = 0.5 * (1 - Math.sqrt(Math.pow(Cbar, 7) / (Math.pow(Cbar, 7) + Math.pow(25, 7))));
  const a1p = (1 + G) * a1, a2p = (1 + G) * a2;
  const C1p = Math.hypot(a1p, b1), C2p = Math.hypot(a2p, b2);
  const h1p = C1p === 0 ? 0 : (Math.atan2(b1, a1p) * 180) / Math.PI + (Math.atan2(b1, a1p) < 0 ? 360 : 0);
  const h2p = C2p === 0 ? 0 : (Math.atan2(b2, a2p) * 180) / Math.PI + (Math.atan2(b2, a2p) < 0 ? 360 : 0);
  const dLp = L2 - L1;
  const dCp = C2p - C1p;
  let dhp = 0;
  if (C1p * C2p !== 0) {
    dhp = h2p - h1p;
    if (dhp > 180) dhp -= 360;
    else if (dhp < -180) dhp += 360;
  }
  const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin((dhp * Math.PI) / 360);
  const Lbarp = (L1 + L2) / 2;
  const Cbarp = (C1p + C2p) / 2;
  let hbarp = h1p + h2p;
  if (C1p * C2p !== 0) {
    if (Math.abs(h1p - h2p) > 180) hbarp += h1p + h2p < 360 ? 360 : -360;
    hbarp /= 2;
  }
  const T =
    1 -
    0.17 * Math.cos(((hbarp - 30) * Math.PI) / 180) +
    0.24 * Math.cos((2 * hbarp * Math.PI) / 180) +
    0.32 * Math.cos(((3 * hbarp + 6) * Math.PI) / 180) -
    0.2 * Math.cos(((4 * hbarp - 63) * Math.PI) / 180);
  const dTheta = 30 * Math.exp(-Math.pow((hbarp - 275) / 25, 2));
  const Rc = 2 * Math.sqrt(Math.pow(Cbarp, 7) / (Math.pow(Cbarp, 7) + Math.pow(25, 7)));
  const Sl = 1 + (0.015 * Math.pow(Lbarp - 50, 2)) / Math.sqrt(20 + Math.pow(Lbarp - 50, 2));
  const Sc = 1 + 0.045 * Cbarp;
  const Sh = 1 + 0.015 * Cbarp * T;
  const Rt = -Math.sin((2 * dTheta * Math.PI) / 180) * Rc;
  return Math.sqrt(
    Math.pow(dLp / (kL * Sl), 2) +
      Math.pow(dCp / (kC * Sc), 2) +
      Math.pow(dHp / (kH * Sh), 2) +
      Rt * (dCp / (kC * Sc)) * (dHp / (kH * Sh))
  );
}

/* ------------------------------------------------------------------ palette index */

export function indexPalette(palette) {
  const jerseysBySet = new Map();
  const setsByHex = new Map();
  const defaultHexBySet = new Map();
  const allHexes = new Set();
  for (const hex of palette.uniquePrimaryHexes || []) allHexes.add(hex.toUpperCase());
  for (const entry of palette.palettes || []) {
    const hexes = [];
    for (const jersey of Object.values(entry.jerseys || {})) {
      const hex = (jersey.primaryHex || '').toUpperCase();
      if (!hex) continue;
      hexes.push(hex);
      allHexes.add(hex);
      if (!setsByHex.has(hex)) setsByHex.set(hex, []);
      setsByHex.get(hex).push(entry.type);
    }
    jerseysBySet.set(entry.type, [...new Set(hexes)]);
    const def = (entry.jerseys?.default?.primaryHex || '').toUpperCase();
    if (def) defaultHexBySet.set(entry.type, def);
  }
  return { jerseysBySet, setsByHex, defaultHexBySet, allHexes: [...allHexes] };
}

function shiftTone(hex, amount) {
  const [r, g, b] = hexToRgb(hex);
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  const mix = amount > 0 ? [255, 255, 255] : [0, 0, 0];
  const k = Math.abs(amount);
  return (
    '#' +
    [r, g, b]
      .map((c, i) => clamp(c + (mix[i] - c) * k).toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

const NEUTRAL = new Set(['#000000', '#181818', '#322D2D', '#535353', '#AEAEAE']);

/* ------------------------------------------------------------------ solver */

/**
 * @param {{spheres: Array<{label:string, fill:string, countries:string[]}>,
 *          adjacency: Array<[string,string]>,
 *          palette: object,
 *          minDeltaE?: number}} input
 * @returns {{spheres: Array, overrides: Array, violations: Array}}
 */
export function resolveClashes({ spheres, adjacency, palette, minDeltaE = MIN_DELTA_E }) {
  const { jerseysBySet, setsByHex, defaultHexBySet, allHexes } = indexPalette(palette);
  const usable = allHexes.filter((hex) => !NEUTRAL.has(hex));
  const n = spheres.length;

  // country -> sphere index
  const owner = new Map();
  spheres.forEach((sphere, i) => {
    for (const country of sphere.countries || []) owner.set(String(country).toLowerCase(), i);
  });

  // adjacency graph over spheres
  const edges = new Set();
  for (const pair of adjacency || []) {
    if (!Array.isArray(pair) || pair.length !== 2) continue;
    const a = owner.get(String(pair[0]).toLowerCase());
    const b = owner.get(String(pair[1]).toLowerCase());
    if (a === undefined || b === undefined || a === b) continue;
    edges.add(a < b ? `${a}|${b}` : `${b}|${a}`);
  }
  const neighbours = Array.from({ length: n }, () => []);
  for (const key of edges) {
    const [a, b] = key.split('|').map(Number);
    neighbours[a].push(b);
    neighbours[b].push(a);
  }

  // Candidate fills per sphere as ladder TIERS. Within a tier we later pick the candidate that is
  // perceptually CLOSEST to the requested colour, so a nation keeps as much of its identity as the
  // adjacency constraint allows instead of jumping to an unrelated hue.
  const tiers = spheres.map((sphere) => {
    const requested = (sphere.fill || '').toUpperCase();
    const base = requested || '#004FCE';
    const uniq = (list) => [...new Set(list.filter(Boolean))];

    // Tier 1: jerseys of the set this colour is the DEFAULT of (strongest identity signal),
    //         then jerseys of any set that merely contains it.
    const defaultSets = (setsByHex.get(requested) || []).filter((type) => defaultHexBySet.get(type) === requested);
    const otherSets = (setsByHex.get(requested) || []).filter((type) => !defaultSets.includes(type));
    const ownJerseys = uniq([
      ...defaultSets.flatMap((type) => jerseysBySet.get(type) || []),
      ...otherSets.flatMap((type) => jerseysBySet.get(type) || [])
    ]);

    // Tier 2: other palette fills, nearest hue first.
    const fallback = [...usable].sort((x, y) => deltaE(base, x) - deltaE(base, y));

    // Tier 3: derived tints/shades - a recorded deviation from R13, only if nothing else works.
    const derived = [0.18, -0.18, 0.32, -0.32].map((amount) => shiftTone(base, amount));

    return [
      [{ hex: requested, step: 'pin' }],
      ownJerseys.map((hex) => ({ hex, step: 'jersey' })),
      fallback.map((hex) => ({ hex, step: 'palette' })),
      derived.map((hex) => ({ hex, step: 'derived' }))
    ].map((tier) => tier.filter((c) => c.hex));
  });

  // Assignment order: higher pin priority first (R8 - the more canonical colour keeps its hex),
  // then hardest (highest degree) first, i.e. DSATUR-ish.
  const priorityOf = (i) => Number(spheres[i].pinPriority || 0);
  const order = Array.from({ length: n }, (_, i) => i).sort(
    (a, b) =>
      priorityOf(b) - priorityOf(a) ||
      neighbours[b].length - neighbours[a].length ||
      a - b
  );

  const assigned = new Array(n).fill(null);
  const overrides = [];
  const violations = [];

  const ok = (hex, i) =>
    neighbours[i].every((j) => {
      const other = assigned[j];
      if (!other) return true;
      return other !== hex && deltaE(hex, other) >= minDeltaE;
    });

  for (const i of order) {
    const requested = (spheres[i].fill || '').toUpperCase();
    const ladder = tiers[i];

    // First tier that has any admissible colour wins; inside it, take the smallest perceptual
    // step away from the requested colour.
    let chosen = null;
    for (const tier of ladder) {
      const valid = tier.filter((c) => ok(c.hex, i));
      if (!valid.length) continue;
      chosen = valid.reduce((best, c) =>
        deltaE(c.hex, requested) < deltaE(best.hex, requested) ? c : best
      );
      break;
    }

    if (!chosen) {
      // Nothing satisfies the floor anywhere in the ladder: take the best available and record it.
      const flat = ladder.flat();
      let best = flat[0], bestScore = -1;
      for (const c of flat) {
        const score = neighbours[i].reduce((acc, j) => {
          const other = assigned[j];
          return other ? Math.min(acc, deltaE(c.hex, other)) : acc;
        }, 999);
        if (score > bestScore) { bestScore = score; best = c; }
      }
      chosen = best;
      violations.push({
        sphere: spheres[i].label,
        fill: chosen.hex,
        bestDeltaE: Number(bestScore.toFixed(1)),
        neighbours: neighbours[i].map((j) => spheres[j].label)
      });
    }
    assigned[i] = chosen.hex;
    if (chosen.hex !== requested) {
      overrides.push({
        sphere: spheres[i].label,
        from: requested,
        to: chosen.hex,
        step: chosen.step,
        reason:
          chosen.step === 'jersey'
            ? 'another jersey of the same Civ VI colour set (clash ladder step 2)'
            : chosen.step === 'palette'
            ? 'different Civ VI palette fill (clash ladder step 4)'
            : 'derived tint/shade (clash ladder step 5, deviation from R13)'
      });
    }
  }

  return {
    spheres: spheres.map((sphere, i) => ({ ...sphere, fill: assigned[i], requestedFill: (sphere.fill || '').toUpperCase() })),
    overrides,
    violations
  };
}

/** Independent re-check of an assignment - used by tests and by the connector's report. */
export function findAdjacencyViolations({ spheres, adjacency, minDeltaE = MIN_DELTA_E }) {
  const owner = new Map();
  spheres.forEach((sphere, i) => {
    for (const country of sphere.countries || []) owner.set(String(country).toLowerCase(), i);
  });
  const seen = new Set();
  const problems = [];
  for (const pair of adjacency || []) {
    if (!Array.isArray(pair) || pair.length !== 2) continue;
    const a = owner.get(String(pair[0]).toLowerCase());
    const b = owner.get(String(pair[1]).toLowerCase());
    if (a === undefined || b === undefined || a === b) continue;
    const key = a < b ? `${a}|${b}` : `${b}|${a}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const hexA = (spheres[a].fill || '').toUpperCase();
    const hexB = (spheres[b].fill || '').toUpperCase();
    if (hexA === hexB) problems.push({ kind: 'same-hex', a: spheres[a].label, b: spheres[b].label, hex: hexA });
    else {
      const d = deltaE(hexA, hexB);
      if (d < minDeltaE) problems.push({ kind: 'delta-e', a: spheres[a].label, b: spheres[b].label, deltaE: Number(d.toFixed(1)) });
    }
  }
  return problems;
}
