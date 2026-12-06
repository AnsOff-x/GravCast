# Page task: swap the letter mark for the Elseworld tree logo

## Assets (already generated, in `assets/logo/`)

| File | Size | Use |
|---|---|---|
| `elseworld-logo.png` | 512px, **transparent** | the brand row in the sidebar (white/light background) |
| `elseworld-logo-tile.png` | 512px, green field kept, rounded 96px | chat avatar, app-icon look, anywhere on a dark or busy background |
| `elseworld-favicon-64.png` | 64px, transparent | `<link rel="icon">` |
| `elseworld-favicon-32.png` | 32px, transparent | `<link rel="icon" sizes="32x32">` |
| `elseworld-logo-sizes.png` | contact sheet | reference only, not shipped |

The green field was keyed out of the transparent set by colour distance with a softened edge, so the
branches have clean anti-aliased outlines and no fringe. Measured legibility: 24-26% of the pixels are
opaque at 20-32px, and the orange branch - the whole point of the mark - survives down to 20px.

Images are **not** affected by the `file://` fetch restriction that affects `units.geojson`: a relative
`<img src>` loads either way, so this change works for a double-clicked page and a served one alike.

## The change

Current markup:

```html
<div class="brand"><div class="mark">A</div><div><div class="eyebrow">Alternative history mapper</div><h1>Elseworld</h1></div></div>
```

Replace the letter tile with the logo:

```html
<div class="brand"><img class="mark" src="assets/logo/elseworld-logo.png" alt="" width="26" height="26"><div><div class="eyebrow">Alternative history mapper</div><h1>Elseworld</h1></div></div>
```

CSS - keep whatever `.mark` already does for sizing/background and add, or replace its rule with:

```css
.mark{flex:0 0 26px;width:26px;height:26px;display:block;object-fit:contain}
```

The existing `.brand{display:flex;align-items:center;gap:11px;margin-bottom:22px}` needs no change. If the
current `.mark` rule paints a background or centres a letter, drop those properties - the PNG carries its
own shape.

Favicon (there is none today), in `<head>`:

```html
<link rel="icon" type="image/png" sizes="32x32" href="assets/logo/elseworld-favicon-32.png">
<link rel="icon" type="image/png" sizes="64x64" href="assets/logo/elseworld-favicon-64.png">
```

Optional, and it looks good: the assistant's chat avatar is currently a letter in a rounded square
(`.avatar`, 26px, `border-radius:9px`). Using the tile variant there gives the mark a second home:

```html
<div class="avatar"><img src="assets/logo/elseworld-logo-tile.png" alt="" width="26" height="26" style="border-radius:9px"></div>
```

If you prefer one asset for everything, use `elseworld-logo-tile.png` in both places - it reads well on the
light sidebar too, it just looks like an app icon rather than a glyph.

## Acceptance

- The brand row shows the tree at 26px, vertically centred with the "Alternative history mapper" eyebrow
  and the "Elseworld" heading; no letter tile, no stray background box behind the tree.
- The tab shows the favicon (over http at least; browsers cache favicons aggressively, so hard-reload).
- Both the double-clicked page and the served page show the logo - no console error about a missing image
  path (`assets/logo/...`).
- Nothing else in the sidebar shifts: the logo is 26px wide, the same as the letter tile it replaces.
