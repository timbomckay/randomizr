# randomizr

A **Gifts Randomizr** — a full-screen party app for drawing names at random, one gift at a time. Add everyone to the list with how many gifts they have, hit **Show**, then click through to reveal who's up next.

Live at [timbomckay.github.io/randomizr](https://timbomckay.github.io/randomizr/).

## Quickstart

There is no build step: the files in the repo are the app.

```bash
npm install && npm run dev
```

| Script | What it does |
| --- | --- |
| `npm run dev` | Zero-dependency static server on [localhost:5173](http://localhost:5173/). Refresh to see changes. |
| `npm run check` | Type-check the JS (JSDoc types) with `tsc`. Nothing is emitted. |
| `npm run vendor` | Copy Lit from `node_modules` into `vendor/`. Run after bumping `lit`. |

There is no test suite and no lint step.

## How it works

The app has two screens, toggled by the `presenting` property on `<the-app>`:

**Entries** — add a name with a gift count, adjust counts inline, remove people. The badge in the heading shows the running total.

**Presenting** — full-screen draw mode.

| Input | Action |
| --- | --- |
| Click, `Space`, `→`, `Enter`, `Tab` | Draw the next name |
| `Esc` | Back to the entry list |
| Fullscreen button | Toggle browser fullscreen |

Each draw decrements that person's gift count and **writes straight back to `localStorage`**, so a session is persistent and picks up where it left off. Once everyone reaches zero the screen settles on "Merry Christmas".

> Testing tip: draws are destructive. To reset, bump the counts back up on the entry screen, or clear the `randomizr` key in `localStorage`.

### The draw order

[`src/utils/stack.js`](src/utils/stack.js) doesn't just shuffle a flat list — that would happily hand someone two gifts in a row. Instead it deals gifts into *bowls*, one bowl per average gift count, shuffles each bowl, then flattens them. Someone with three gifts lands in three different bowls and so gets spread across the running order. [`shuffle.js`](src/utils/shuffle.js) is a plain Fisher-Yates.

## Stack

- [Lit](https://lit.dev) 3: web components, everything renders in shadow DOM
- Plain JavaScript with [JSDoc types](https://www.typescriptlang.org/docs/handbook/jsdoc-supported-types.html), checked by TypeScript but never compiled
- Plain CSS: custom properties for colours, a shared reset per shadow root

The browser loads the source directly as native ES modules. See [ADR 0004](docs/adr/0004-buildless.md) for why.

### Lit without a bundler

Lit is **vendored**: `npm run vendor` copies its production modules into `vendor/`, which is committed, and an import map in [`index.html`](index.html) points the bare `lit` imports there. The app never depends on a CDN.

Components use `static properties` and `customElements.define()` in place of decorators. Initialize reactive properties **in the constructor**: a class field would shadow Lit's generated accessor and the property would stop triggering updates.

### Styles inside shadow DOM

Page styles don't reach into shadow roots, so every component adopts [`src/styles/base.js`](src/styles/base.js), a small reset, alongside its own Lit `css` block. Custom properties *do* inherit through shadow boundaries, so the colour tokens live once in [`src/index.css`](src/index.css).

## Layout

```
index.html        import map + entry point
src/
  app/            <the-app>: root shell, view switching, fullscreen
  views/
    entries/      <the-entries>: the name/count list
    presenting/   <the-presenting>: the draw screen
  components/     <the-clock>, <snow-effect>
  styles/base.js  shared reset for shadow roots
  utils/
    stack.js      draw-order generator
    shuffle.js    Fisher-Yates
    storage.js    localStorage read/write
  index.css       page styles and colour tokens
assets/           fonts and images
vendor/           Lit, copied from node_modules (committed)
scripts/          dev server and vendoring
```

All paths are relative, so the app works from any subpath (GitHub Pages serves it at `/randomizr/`).

## Deploying

Pushing to `master` triggers [`.github/workflows/gh-pages.yml`](.github/workflows/gh-pages.yml), which copies `index.html`, `src/`, `assets/` and `vendor/` into a folder and publishes it to GitHub Pages. Nothing is built.

Dependency updates arrive as a single batched PR each month (see [`.github/dependabot.yml`](.github/dependabot.yml)). After a `lit` bump, run `npm install && npm run vendor` and commit `vendor/`, or the app keeps running the old copy.
