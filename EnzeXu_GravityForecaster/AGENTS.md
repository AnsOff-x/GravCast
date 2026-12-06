# AGENTS.md

Project guidance for this repo. Keep it small and durable.

## What this is

The **Alternate History Visualizer** prototype: a single static page with a Leaflet map, a timeline
slider, preset scenarios, and a chat box that generates new scenarios through a local DeepSeek
connector. Status: working prototype on **modern country outlines** - historical geometry is still
open work.

## The spec lives elsewhere (do not copy it here)

The build specification is a Codex skill, reached through a junction:

```
.agents/skills/alternate-history-visualizer   ->   C:\Users\34476\Desktop\DeepSeek\.agents\skills\alternate-history-visualizer
```

- Read `.agents/skills/alternate-history-visualizer/SKILL.md` first; it routes to the right reference
  file. Requirements are `R1`-`R14`, open questions are `OQ-1`-`OQ-11`.
- **Never copy the skill into this repo.** Edit the canonical copy above (or ask the user to), so the
  two workspaces cannot drift. This repo already lost the Chinese requirement appendix once that way.
- Exception: `assets/civ6-palettes.json` is a **runtime** copy the connector reads. Regenerate it with
  `scripts/extract-civ6-colors.ps1` in the canonical skill and copy it over.

## Run it

```
$env:DEEPSEEK_API_KEY = Read-Host "Paste DeepSeek API key"
node .\deepseek-server.mjs      # serves http://127.0.0.1:8787
```

then open `alt history.html`.

- `node` is **not on PATH** on this machine. Either install Node 20+, or use the bundled runtime:
  `C:\Users\34476\AppData\Local\Programs\DeepSeek Harness\resources\runtime\primary-runtime\dependencies\node\bin\node.exe`
- The connector binds to `127.0.0.1` only and refuses non-local origins. Without `DEEPSEEK_API_KEY`
  it still starts and answers `503` with a setup hint - that is expected, not a bug.
- `DEEPSEEK-SETUP.md` is user-facing and mostly accurate, except it says the map loads "tiles": it does
  not, there are no raster tiles, only vector country polygons from a CDN.

## Colour rules (R7, R8, R13, R14) - easy to get wrong

- Every fill must be a hex from `assets/civ6-palettes.json` (`uniquePrimaryHexes`). Never invent one.
- **Adjacent nations must differ** - checked as exact hex inequality *and* a CIEDE2000 perceptual floor
  (`MIN_DELTA_E = 20`). Non-adjacent nations *may* share a colour.
- `colour-solver.mjs` implements this. The page sends the border graph it derives from the loaded
  GeoJSON as `adjacency: [[countryA, countryB], ...]`; the connector runs the solver before replying
  and returns `colourReport` with any `overrides` and `violations`.
- The solver moves a clashing nation along the clash ladder - its own Alt jersey first, then the
  closest other palette fill, then a derived tint as a last resort. `sphere.pinPriority` (optional,
  higher wins) decides which of two pinned nations keeps its colour; without it, degree order decides.
- Test after any change: `node colour-solver.test.mjs` (13 checks, exits non-zero on failure).

## Gotchas

- **Never rewrite these files with PowerShell `Get-Content` + `Set-Content`.** Windows PowerShell 5.1
  reads BOM-less UTF-8 as ANSI, so a round trip double-encodes every non-ASCII character. Use
  `[System.IO.File]::ReadAllText`/`WriteAllText` with an explicit `UTF8Encoding($false)`, or editor tools.
- **JSON must not start with a UTF-8 BOM** - `JSON.parse` throws and the connector dies at startup.
  The palette is written BOM-less by the extractor; strip defensively with `.replace(/^\uFEFF/, '')`.
- `alt history.html` declares `charset=utf-8`; keep it valid UTF-8 (a single stray byte once broke the
  whole file's decoding and the Turkish alias).

## Known follow-ups (agreed, not yet done)

1. **Switch the model call to `strict` mode**: `https://api.deepseek.com/beta` plus
   `tools[].function.strict = true`, reading `tool_calls[0].function.arguments`. The current
   `response_format: {type:'json_object'}` may occasionally return empty content (documented upstream).
   In strict mode every object property must be `required` with `additionalProperties: false`.
2. **Historical geometry** (R3/R6/R10): replace modern country outlines with per-year historical
   boundaries and period-appropriate English names.
3. **Timeline range** (R5): verify the slider spans 4000 BC to 1950 AD and that borders change with it.

## Open page task (Codex owns alt history.html)

PAGE-TASK-delta-rendering.md - make generated borders actually move with the timeline by replaying
each event's 	erritoryChanges, plus fix the slider's max year (1949 -> 1950). The connector, palette
and validators are already done; do not change them. Run `node scenario-validator.test.mjs` and
`node colour-solver.test.mjs` before and after - both must stay green.

## Watching token spend (connector-side, no page change)

- The connector sizes max_tokens from the schema's own worst case (~4150 tokens) plus thinking
  headroom, so a valid answer can no longer be truncated. Override with `MAX_TOKENS` if needed.
- Each successful request logs prompt/completion/reasoning tokens to the PowerShell window.
- `GET http://127.0.0.1:8787/api/usage` returns the running session totals.
- Set `TOKEN_BUDGET` (e.g. 200000) before starting to stop answering once the session has spent it.

## Acceptance runbook

ACCEPTANCE-delta-rendering.md - a console-only check for the territory replay. No connector, no API
key, no tokens: it registers a `deepseek_fixture` scenario and asks the page's own functions what each
country's owner is at 1680/1690/1700/1810/1830/1900, then lists what to look at on the map.

## Automated acceptance for the page (no browser, no API, no tokens)

`node acceptance-page-functions.mjs` - extracts `countryKey/buildTerritoryIndex/timelineFor/ownerAt/`
`regionIndexFor/historicalRegionName` straight out of `alt history.html` by brace matching, evaluates
them with the same globals the page provides, and runs the runbook probes. 22 checks; exits non-zero on
failure. Run it after every page change: it catches a broken replay in seconds.

What it does NOT cover: fill repainting in the DOM and drag smoothness. Those need one look in a browser
(the DevTools part of `ACCEPTANCE-delta-rendering.md`). Headless Chrome/Edge cannot run inside the DSH
sandbox (crashpad OpenProcess denied / process-singleton lock denied), so that part is manual or Codex's.

## Province-level territory (connector ready, page pending)

- Data: `assets/units.geojson` (4.2 MB, 4,596 admin-1 units, ids like `DE-BY`) and
  `assets/units-index.json` (0.4 MB).
- Rebuild them any time with `node build-units.mjs --target-mb 5 --round 3` (downloads Natural Earth
  admin-1 10m into `data/raw/`; picks the finest simplification that fits the size target).
- Enable province-level scenarios with ` = '1'` **after** the page can render unit ids;
  see `PAGE-TASK-unit-territory.md`. Until then it defaults to country-level territory.

## Territory level and other knobs: connector-config.json (no restart needed)

`connector-config.json` in this folder is re-read on **every request**, so editing it applies
immediately. Precedence: the request body from the page > this file > environment variable > default.

- `unitLevel`: true -> province units (ISO-3166-2 ids). Omitted by default so `` still works.
- `reasoningEffort`: none | low | high | max (default none; the token budget follows automatically).
- `maxTokens`, `tokenBudget`: overrides, 0 = derive / unlimited.
- `GET /api/usage` reports the effective settings and the running totals.

Page work still open: send `unitLevel` in the POST body to give the user a UI switch, and show
`colourReport.territory` (already returned) plus the `warnings` array next to each reply.
