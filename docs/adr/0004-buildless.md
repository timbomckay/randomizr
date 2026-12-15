# Buildless: the source files are the app

The app has no build step. The browser loads the committed files directly as native ES modules: plain JavaScript with JSDoc types (checked by `tsc`, never compiled), plain CSS in Lit `css` blocks, and Lit vendored into `vendor/` behind an import map. This replaced Vite, TypeScript compilation and Tailwind.

The reason is longevity and simplicity. This repo dates to 2016, gets worked on mostly around Christmas, and has to run on the day without any tooling. A build chain needs upkeep every year (Dependabot bumps, config migrations), while files the browser runs as-is keep working. It also makes self-hosting a matter of copying a folder.

## Considered options

- **Keep Tailwind, with its CLI as the only build step**: rejected because CSS would still need a compile. The app has only a few screens, and shadow DOM already scopes styles, so utility classes weren't buying much.
- **Load Lit from a CDN**: rejected because Christmas morning shouldn't depend on someone else's server (see [ADR 0002](0002-local-first-draw.md)).
- **Native CSS module imports** (`import sheet from "./x.css" with { type: "css" }`): rejected for now because browser support is uneven, especially Safari and older TV browsers. Lit `css` blocks work everywhere.

## Consequences

- Bumping `lit` takes `npm run vendor` and a commit of `vendor/`.
- Lit decorators aren't available. Components use `static properties`, with reactive properties initialized in the constructor (class fields would shadow Lit's accessors).
- No minification. The whole app plus Lit is a few hundred KB, which is fine.
