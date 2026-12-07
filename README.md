# Dither River

An animated, ordered (Bayer 8×8) dither field drawn on a `<canvas>`. It drifts slowly like water, and the pointer pushes through it like a finger in a river, leaving a short rainbow wake. It is packaged as a [Claude skill](https://docs.claude.com/en/docs/agents-and-tools/agent-skills/overview), so you can ask Claude to "add the dither river" to any page.

![A browser window with the dither river flowing through its hero, over the footer river on black, beside a Claude prompt: "add the dither river to my site"](demo/preview.png)

Made by [David Ofiare](https://github.com/artofofiare).

## Two variants

- **hero**: sits in the bottom-left of a light section and spills past its bottom edge, dissolving into the next section.
- **footer**: rises from the bottom of a black footer with a slow, uneven top edge.

Both have no dependencies, run at about 30 fps, pause off screen and respect `prefers-reduced-motion`.

## Install the skill

The skill is the [`dither-river/`](dither-river/) folder (one `SKILL.md`).

- **Claude Code**: copy the folder into `~/.claude/skills/` (for you) or `.claude/skills/` in a project.
- **Claude apps**: zip the `dither-river` folder and upload it as a skill in your settings.

Then ask Claude something like "add the dither river footer to this page".

## Use it without Claude

[`demo/dither-river.js`](demo/dither-river.js) is the engine on its own:

```html
<canvas id="river" style="position:absolute;left:0;bottom:0;width:100%;height:400px;image-rendering:pixelated"></canvas>
<script type="module">
  import { ditherRiver } from "./dither-river.js";
  const stop = ditherRiver(document.getElementById("river"), { variant: "footer" });
</script>
```

Options: `variant` (`"hero"` or `"footer"`), `cell`, `palette` (`"light"`, `"dark"` or your own colours), `spill`, `rainbow`, `speed`. The full CSS for each variant and a React wrapper are in [`SKILL.md`](dither-river/SKILL.md). [`demo/index.html`](demo/index.html) shows both variants; serve the folder over HTTP to open it.

## Licence

[MIT](LICENSE) ©2026, Art of Ofiare
