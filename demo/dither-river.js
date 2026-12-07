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
