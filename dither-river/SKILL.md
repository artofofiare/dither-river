---
name: dither-river
description: Add the "dither river" effect (animated Bayer-dithered green field with a rainbow pointer wake) to any page or site, as a hero spill or a footer rise.
---

# Dither River

An ordered (Bayer 8×8) dither field drawn on a `<canvas>` at low cell resolution and scaled up pixelated. It drifts slowly like water, and the pointer pushes the field like a finger through a river, leaving a short rainbow wake. It comes from the Art of Ofiare site (`src/components/Dither.jsx`: `DitherField` in the home hero, `DitherFlow` in the footer).

Two variants:

| Variant | Where | Look | Defaults |
|---|---|---|---|
| `hero` | Inside a light section | Heavy at the bottom-left, ridges drifting right, spills past the section's bottom edge and dissolves over the next section | `cell: 4`, palette `light`, `spill: 140` |
| `footer` | Bottom of a dark footer | Rises from the bottom edge with a slow, uneven top line that dissolves into black | `cell: 5`, palette `dark` |

## How to apply it

1. Ask (or infer) which variant, which element it goes in, and whether the brand greens stay or a custom palette is wanted. Default to the brand greens.
2. Add the engine below as a file in the project (for example `src/lib/dither-river.js`). Copy it exactly; it has no dependencies.
3. Add a `<canvas>` with the CSS for the variant, and call `ditherRiver(canvas, { variant })`. In React use the wrapper. Keep the returned `destroy` function and call it on unmount.
4. The container must be `position: relative`. For `hero`, the section also needs `overflow: visible` so the spill can show, and the canvas sits above the next section (`z-index`) with `pointer-events: none`.
5. Check it in a browser: the field should paint one still frame at once, start moving after the page settles, and show a rainbow wake when the pointer moves over the heavy part. With `prefers-reduced-motion`, it stays still and has no wake; that is intended.

Options for `ditherRiver(canvas, opts)`:
- `variant`: `"hero"` or `"footer"`.
- `cell`: px per dither cell. Bigger is chunkier and cheaper.
- `palette`: `"light"`, `"dark"`, or an array `[null, [r,g,b], ...]` from faintest to strongest; index 0 must be `null` (transparent).
- `spill` (hero): px of the canvas that hang below the section edge and dissolve.
- `rainbow`: `false` turns off the pointer wake.
- `speed`: drift speed multiplier (default 1).

To recolor for another brand, keep 4 steps after `null`, from a pale tint to the deepest shade on light grounds, or from near-black to the pale tint on dark grounds.

## Engine (`dither-river.js`)

```js
/* Dither River: an ordered (Bayer 8x8) dither field drawn at cell resolution,
   drifting slowly like water, with a pointer trail that pushes the field and
   leaves a short rainbow wake. No dependencies. */

const BAYER = [
  0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26,
  12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22,
  3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25,
  15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21
].map(v => (v + 0.5) / 64);
const bayer = (x, y) => BAYER[(y & 7) * 8 + (x & 7)];
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const tone = (v, x, y, steps) => { const s = clamp(v, 0, 0.9999) * steps, f = Math.floor(s); return f + (s - f > bayer(x, y) ? 1 : 0); };

/* Palettes: index 0 is transparent, then the ramp the field climbs through. */
export const PALETTES = {
  light: [null, [166, 207, 198], [47, 143, 128], [21, 86, 78], [15, 65, 59]], // on light grounds
  dark:  [null, [16, 44, 40], [21, 86, 78], [47, 143, 128], [166, 207, 198]],  // on black
};
export const RAINBOW = [[255, 99, 99], [255, 160, 64], [255, 214, 72], [96, 214, 128], [72, 186, 255], [124, 112, 255], [222, 104, 240]];

/* "hero": heavy at the bottom-left, ridges drifting, dissolving below the
   section edge over the last `spill` px of the canvas. */
function heroValue(fx, fy, T, c) {
  const fade = Math.min(1, Math.max(0, fy) / 0.32);
  const by = Math.min(1, fy / c.bodyH);
  const edge = (Math.pow(clamp(1 - fx), 1.4) * 0.95 + by * 0.3 - 0.12) * fade * fade;
  const ridge = Math.sin(fx * 7 + T * 3 + Math.sin(fy * 3 + T) * 1.5) * 0.12 +
    Math.sin(fy * 11 - T * 2 + fx * 4) * 0.08 + Math.sin((fx + fy) * 19 + T * 5) * 0.04;
  let v = edge + ridge * fade;
  if (fy > c.bodyH) {
    const depth = (fy - c.bodyH) / (1 - c.bodyH);
    const line = 0.25 + 0.45 * clamp(1 - fx * 1.2) + 0.18 * Math.sin(fx * 9 + T * 4) + 0.1 * Math.sin(fx * 23 - T * 6);
    v *= 1 - smooth(0, Math.max(0.08, line), depth);
  }
  return v;
}
const heroMask = (fx, fy, c) =>
  smooth(0, 0.08, fx) * (1 - smooth(0.32, 0.62, fx)) * smooth(0.05, 0.3, fy) * (1 - smooth(c.bodyH - 0.08, c.bodyH + 0.1, fy));

/* "footer": the mirror. Rises from the bottom edge with a slow, uneven top edge. */
function flowValue(fx, fy, T) {
  const line = 0.32 + 0.16 * Math.sin(fx * 5 + T * 3) + 0.09 * Math.sin(fx * 13 - T * 5) + 0.04 * Math.sin(fx * 29 + T * 7);
  const body = clamp((fy - line) / (1 - line));
  const ridge = Math.sin(fx * 7 - T * 3 + Math.sin(fy * 3 - T) * 1.5) * 0.1 +
    Math.sin(fy * 11 + T * 2 + fx * 4) * 0.07 + Math.sin((fx - fy) * 19 - T * 5) * 0.04;
  const v = Math.pow(body, 0.9) * 0.8 + ridge * smooth(0, 0.25, body);
  return fy < line ? v * smooth(line - 0.12, line, fy) : v;
}
const flowMask = (fx, fy) => smooth(0, 0.1, fx) * smooth(0, 0.1, 1 - fx) * smooth(0.1, 0.45, fy);

export const VARIANTS = {
  hero:   { cell: 4, palette: "light", value: heroValue, mask: heroMask, rainbowFloor: 0.06, spill: 140 },
  footer: { cell: 5, palette: "dark",  value: flowValue, mask: flowMask, rainbowFloor: 0.15, spill: 0 },
};

/* ditherRiver(canvas, { variant, cell, palette, spill, rainbow, speed }) -> destroy() */
export function ditherRiver(cv, opts = {}) {
  const V = { ...VARIANTS[opts.variant || "hero"], ...opts };
  const palette = typeof V.palette === "string" ? PALETTES[V.palette] : V.palette;
  const { cell, value, mask, rainbowFloor, spill } = V;
  const rainbow = V.rainbow !== false, speed = V.speed ?? 1;
  const ctx = cv.getContext("2d");
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const steps = palette.length - 1, LIFE = 1100, MAX = 14;
  let raf = 0, w = 0, h = 0, img, data = {}, visible = true, last = null, prev = -1e9, live = false;
  const trail = [];

  function size() {
    const r = cv.getBoundingClientRect();
    w = Math.max(1, Math.ceil(r.width / cell)); h = Math.max(1, Math.ceil(r.height / cell));
    cv.width = w; cv.height = h;
    img = ctx.createImageData(w, h);
    data = { bodyH: 1 - spill / (h * cell) };
    if (still || !live) draw(performance.now());
  }
  function onMove(e) {
    if (still || !visible || !live || !rainbow) return;
    const r = cv.getBoundingClientRect();
    const x = (e.clientX - r.left) / cell, y = (e.clientY - r.top) / cell, R = 30;
    if (x < -R || y < -R || x > w + R || y > h + R) { last = null; return; }
    if (last && Math.abs(x - last.x) + Math.abs(y - last.y) < 1.5) return;
    const vx = last ? clamp(x - last.x, -6, 6) : 0, vy = last ? clamp(y - last.y, -6, 6) : 0;
    trail.push({ x, y, vx, vy, t: performance.now() });
    if (trail.length > MAX) trail.shift();
    last = { x, y };
    if (!raf) raf = requestAnimationFrame(draw);
  }
  function draw(t) {
    raf = 0;
    if (live && t - prev < 32) { if (!still && visible) raf = requestAnimationFrame(draw); return; } // ~30fps
    prev = t;
    while (trail.length && t - trail[0].t > LIFE) trail.shift();
    const d = img.data, T = t * 0.00012 * speed, R = 26;
    const pts = trail.map(p => { const a = (t - p.t) / LIFE, rad = R * (0.6 + a * 1.4); return { ...p, a, g: 1 - a, rad2: rad * rad, lim: rad * 1.6 }; });
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let sx = x, sy = y, rip = 0, rw = 0;
      for (const p of pts) {
        const dx = x - p.x, dy = y - p.y;
        if (dx > p.lim || dx < -p.lim || dy > p.lim || dy < -p.lim) continue;
        const d2 = dx * dx + dy * dy, f = Math.exp(-d2 / p.rad2) * p.g;
        sx -= p.vx * f * 2.2; sy -= p.vy * f * 2.2;
        rip += Math.sin(Math.sqrt(d2) * 0.55 - p.a * 14) * f * 0.16;
        if (f > rw) rw = f;
      }
      const v = value(sx / w, sy / h, T, data) + rip;
      if (rw > 0.05 && mask) rw *= mask(x / w, y / h, data);
      const i = (y * w + x) * 4;
      if (rw > 0.05 && v > rainbowFloor && rw * 0.38 > bayer(x, y)) {
        const c = RAINBOW[((((x + y) * 0.18 + t * 0.004) | 0) % 7 + 7) % 7];
        d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; continue;
      }
      const c = palette[tone(v, x, y, steps)];
      if (c) { d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; } else d[i + 3] = 0;
    }
    ctx.putImageData(img, 0, 0);
    if (live && !still && visible) raf = requestAnimationFrame(draw);
  }

  size();
  const ro = new ResizeObserver(size); ro.observe(cv);
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && live && !still && !raf) raf = requestAnimationFrame(draw); });
  io.observe(cv);
  addEventListener("pointermove", onMove, { passive: true });
  const idle = window.requestIdleCallback || (f => setTimeout(f, 1200));
  const go = () => { live = true; if (!still && visible && !raf) raf = requestAnimationFrame(draw); };
  let idleId = 0;
  const kick = () => { idleId = idle(go, { timeout: 2500 }); };
  if (document.readyState === "complete") kick(); else addEventListener("load", kick, { once: true });
  return () => { live = false; (window.cancelIdleCallback || clearTimeout)(idleId); cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); removeEventListener("pointermove", onMove); };
}
```

## React wrapper

```jsx
import { useEffect, useRef } from "react";
import { ditherRiver } from "./dither-river.js";

export function DitherRiver({ variant = "hero", className = "", spill = 140, ...opts }) {
  const ref = useRef(null);
  const key = JSON.stringify(opts);
  useEffect(() => ditherRiver(ref.current, { variant, spill: variant === "hero" ? spill : 0, ...opts }), [variant, spill, key]);
  return <canvas ref={ref} className={`dither-river ${variant} ${className}`} style={{ "--spill": spill + "px" }} aria-hidden="true" />;
}
// <section className="hero"> ... <DitherRiver variant="hero" spill={140} /></section>
// <footer className="foot"> ... <DitherRiver variant="footer" /></footer>
```

Plain HTML: `<canvas class="dither-river hero" style="--spill:140px"></canvas>` then `ditherRiver(document.querySelector(".dither-river.hero"), { variant: "hero" })` from a `<script type="module">`.

## CSS

```css
.dither-river{position:absolute;left:0;image-rendering:pixelated;pointer-events:none}

/* hero: bottom-left of a light section, spilling past its bottom edge */
.hero{position:relative;overflow:visible}
.dither-river.hero{bottom:calc(-1 * var(--spill,140px));width:64%;height:calc(62% + var(--spill,140px));z-index:3;
  -webkit-mask-image:linear-gradient(90deg,#000 50%,transparent 98%);mask-image:linear-gradient(90deg,#000 50%,transparent 98%)}
@media (max-width:820px){.dither-river.hero{width:100%;height:calc(42% + var(--spill,140px))}}

/* footer: rising from the bottom of a black footer, content above it */
.foot{position:relative;background:#000}
.foot .wrap{position:relative;z-index:1}
.foot .base{padding-bottom:clamp(170px,19vw,320px)} /* leave room for the river */
.dither-river.footer{right:0;bottom:0;width:100%;height:clamp(220px,24vw,400px);z-index:0}
```

## Notes

- Runs at about 30 fps, pauses when off screen (IntersectionObserver), and resizes with the element (ResizeObserver).
- Cost scales with cell count: on very large canvases raise `cell` rather than shrinking the element.
- Brand greens: pale `#a6cfc6`, mid `#2f8f80`, pine `#15564e`, deep `#0f413b`.
