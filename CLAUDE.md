# Randomizr

Randomizr decides who opens the next gift at our family Christmas gathering. It runs full screen on a TV, and each draw reveals who opens next. It's built for the family first, but open to anyone, and it's Christmas-only for now.

- **Vocabulary:** read [GLOSSARY.md](GLOSSARY.md) before naming anything (person, gift count, draw, bowl, display, remote…). Use its terms in code, issues and commits, even where older code says "entry" or "profile".
- **Decisions:** read [docs/adr/](docs/adr/) before proposing anything about the backend, the phone remote, hosting or offline behaviour. Add an ADR when a decision is hard to reverse and a future reader would ask why.
- **How it works:** the [README](README.md) covers the stack, layout, the bowl-based draw order, styling inside shadow DOM, and deploys.

## Working on it

- Draws are destructive: each one writes the lower gift count straight back to `localStorage` (the `randomizr` key) and adds to the year's draw history (`randomizr:history`). Locally that's a shared test playground, not family data: seed whatever a test needs, no restore required.
- **Buildless** ([ADR 0004](docs/adr/0004-buildless.md)): the browser runs the committed files as-is. Write plain JS with JSDoc types and plain CSS. No TypeScript syntax, decorators, Tailwind or bundler-only imports. `npm run check` type-checks.
- In Lit components, initialize reactive properties in the constructor, never as class fields. A class field shadows Lit's accessor and silently stops updates.
- `lit`, `peerjs` and `lean-qr` are vendored into `vendor/`. After bumping one, run `npm run vendor` and commit `vendor/`.
- Every view renders inside shadow DOM, so accessibility-tree lookups in the browser pane can't reach inputs. Use screenshots and coordinates.
- There are no tests and no lint. `npm run dev` serves the repo, and a refresh picks up changes.
- Commit and push straight to `master`, which deploys to GitHub Pages.

## Direction

The roadmap lives in GitHub issues, in this order:

1. Done: slot-machine reveal (#16), fullscreen icon (#17), accessibility (#31), give everyone a default count (#32), kids-first groups (#35), draw history and skip (#33), phone remote over WebRTC (#36, [ADR 0003](docs/adr/0003-webrtc-phone-remote.md)), end-of-game stats (#41).
2. **Next:** the backend below.
3. Self-hosted backend with saved family data: people, events, attendees (#15, [ADR 0001](docs/adr/0001-self-hosted-backend.md)).
4. Shared access: RSVPs, opt-outs, person details, gift pledges (#37).
5. Secret Santa generated from family relationships (#38).
6. 3D room reveal (#39): the camera pans between each person's gift pile in a glittery infinite space.
7. Theming beyond Christmas (#40).
8. PWA / mobile app (#20).

The draw must always work without the server ([ADR 0002](docs/adr/0002-local-first-draw.md)).
