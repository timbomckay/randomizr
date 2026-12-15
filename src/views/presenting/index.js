import { LitElement, html, css, nothing } from "lit";
import { keyed } from "lit/directives/keyed.js";
import { base } from "../../styles/base.js";
import { stackGenerator, getStorage, updateStorage } from "../../utils/index.js";
import "../../components/the-clock.js";

/** @typedef {import("../../utils/storage.js").Person} Person */

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

// The reel: a column of full-screen names that scrolls up and eases to a stop
// on the person drawn. Tune the feel here.
const REEL = {
  /** names that pass by, including the one it lands on */
  length: 10,
  duration: 3400,
  /**
   * Gentle start, long stop. Every name is one screen tall, so if the reel
   * moves close to a whole name per frame, the wagon-wheel effect makes it
   * look like it's running backwards. Keep the top speed under about a
   * quarter of a name per frame on a 30fps TV (~7.5 names a second). These
   * settings peak at 7.5/s, about half a second in. More names or a shorter
   * duration both raise that.
   */
  easing: "cubic-bezier(0.3, 0.7, 0.2, 1)",
  /** motion blur at full speed, clearing as the reel slows */
  blur: 10,
  /**
   * How far the reel zooms out while it's fast (1 = no zoom), so several
   * names are on screen at once. It zooms back to full size for the landing.
   * Zooming doesn't change names-per-frame, so it doesn't affect the
   * wagon-wheel limit above.
   */
  zoom: 0.4,
  /** extra names above the first and below the winner, seen when zoomed out */
  padding: 2,
};

const DRAW_KEYS = new Set([" ", "Enter", "ArrowRight"]);

export class ThePresenting extends LitElement {
  static properties = {
    list: { state: true },
    history: { state: true },
    active: { state: true },
    reel: { state: true },
  };

  constructor() {
    super();
    this.list = getStorage();
    /** @type {string[]} */
    this.history = [];
    /** @type {string | undefined} uid of the person just drawn */
    this.active = undefined;
    /** @type {string[] | null} names on the reel while it's spinning */
    this.reel = null;
    /** @type {Animation[]} */
    this.spin = [];
    /** whether the last draw landed off the reel, or should fade in */
    this.landedFromReel = false;
    this.stack = stackGenerator();
    this.total = 0;
  }

  get identity() {
    return this.list.find((i) => i.uid === this.active);
  }

  get revealing() {
    return this.reel != null;
  }

  connectedCallback() {
    super.connectedCallback();

    this.total = this.list.map((x) => parseInt(x.count) || 0).reduce((acc, curr) => acc + curr, 0);

    this.addEventListener("click", this._advance);
    // on the window, not the element: the element never has focus, so a
    // listener on it would never hear the keys
    window.addEventListener("keydown", this._handleKeydown);

    this._draw();
  }

  disconnectedCallback() {
    this.removeEventListener("click", this._advance);
    window.removeEventListener("keydown", this._handleKeydown);
    this.spin.forEach((a) => a.cancel());

    super.disconnectedCallback();
  }

  reelTemplate() {
    return html`
      <div class="reel" aria-hidden="true">
        <div class="zoom">
        <div class="strip">
          ${(this.reel ?? []).map(
            (name) =>
              html`<div class="cell">
                <h1>${name}</h1>
                <h2>&nbsp;</h2>
              </div>`,
          )}
        </div>
        </div>
      </div>
    `;
  }

  titleTemplate() {
    if (this.revealing) return this.reelTemplate();

    const person = this.identity;

    if (person == null) {
      return html`<h1 class="ending fade">Merry Christmas</h1>`;
    }

    // keyed on the draw number so the elements, and their entrance
    // animations, are fresh for every draw
    return keyed(
      this.history.length,
      html`
        <h1 class=${this.landedFromReel ? "" : "fade"}>${person.name}</h1>
        <h2 class="fade">${this.subtitle(person)}</h2>
      `,
    );
  }

  /** @param {Person} person */
  subtitle(person) {
    const remaining = Number(person.count);
    if (!remaining) return "Last One Make It Count";
    return remaining === 1 ? "1 gift remaining" : `${remaining} gifts remaining`;
  }

  announcement() {
    if (this.revealing) return "";
    const person = this.identity;
    if (person == null) return this.history.length ? "All gifts opened. Merry Christmas!" : "";
    return `${person.name}. ${this.subtitle(person)}.`;
  }

  clockTemplate() {
    return html`<div class="status">
      <the-clock></the-clock>
      <span>${this.history.length}/${this.total}</span>
    </div>`;
  }

  render() {
    return html`
      ${this.titleTemplate()}${this.clockTemplate()}
      <p class="visually-hidden" aria-live="polite">${this.announcement() || nothing}</p>
    `;
  }

  end() {
    this.dispatchEvent(new CustomEvent("end"));
  }

  /** Skips a spinning reel to its stop, otherwise draws the next person. */
  _advance = () => {
    if (this.revealing) {
      this._land();
    } else {
      this._draw();
    }
  };

  _draw() {
    this.active = this.stack.next().value ?? undefined;

    if (this.active == null) return;

    // reassign rather than push: Lit compares state by identity, so an
    // in-place mutation would not queue an update
    this.history = [...this.history, this.active];

    const target = this.list.find((i) => i.uid === this.active);

    if (target) target.count = String(Number(target.count) - 1);

    updateStorage(this.list);

    this._reveal(target?.name ?? "");
  }

  /** @param {string} winner */
  async _reveal(winner) {
    // names still in play, plus whoever was just drawn (who may be on 0 now)
    const names = this.list
      .filter((p) => Number(p.count) > 0 || p.uid === this.active)
      .map((p) => p.name);

    if (reducedMotion.matches || names.length < 2) {
      this.landedFromReel = false;
      return;
    }

    // a random run of names that never repeats back to back: padding, the
    // spin itself ending on the winner, then padding below it
    /** @param {string | undefined} not */
    const pick = (not) => {
      const options = names.filter((n) => n !== not);
      return options[Math.floor(Math.random() * options.length)];
    };
    const reel = [winner];
    while (reel.length < REEL.length + REEL.padding) reel.unshift(pick(reel[0]));
    for (let i = 0; i < REEL.padding; i++) reel.push(pick(reel.at(-1)));

    const first = REEL.padding;
    const last = REEL.padding + REEL.length - 1;

    this.reel = reel;
    this.landedFromReel = true;
    await this.updateComplete;

    const viewport = this.renderRoot.querySelector(".reel");
    const zoom = this.renderRoot.querySelector(".zoom");
    const strip = this.renderRoot.querySelector(".strip");
    if (!(viewport instanceof HTMLElement) || !(zoom instanceof HTMLElement)) return;
    if (!(strip instanceof HTMLElement)) return;

    const h = viewport.clientHeight;
    /** @type {KeyframeAnimationOptions} */
    const timing = { duration: REEL.duration, easing: REEL.easing, fill: "forwards" };

    this.spin = [
      strip.animate(
        [
          { transform: `translateY(-${first * h}px)` },
          { transform: `translateY(-${last * h}px)` },
        ],
        timing,
      ),
      viewport.animate([{ filter: `blur(${REEL.blur}px)` }, { filter: "blur(0)" }], timing),
      // out by the time it's at full speed, hold, then back in while it slows
      zoom.animate(
        [
          { transform: "scale(1)", easing: "ease-in-out" },
          { transform: `scale(${REEL.zoom})`, offset: 0.2 },
          { transform: `scale(${REEL.zoom})`, offset: 0.5, easing: "ease-in-out" },
          { transform: "scale(1)" },
        ],
        { duration: REEL.duration, fill: "forwards" },
      ),
    ];

    const spin = this.spin;
    // a cancelled spin rejects, and a skipped one has already landed
    spin[0].finished.then(() => spin === this.spin && this._land()).catch(() => {});
  }

  _land() {
    this.spin.forEach((a) => a.cancel());
    this.spin = [];
    this.reel = null;
  }

  /** @param {KeyboardEvent} e */
  _handleKeydown = (e) => {
    if (e.key === "Escape") {
      this.end();
    } else if (DRAW_KEYS.has(e.key)) {
      // a button tabbed to (close, fullscreen) keeps its own Enter/Space.
      // Mouse clicks don't leave focus behind: see blurAfterClick in the-app.
      if (e.composedPath()[0] instanceof HTMLButtonElement) return;
      e.preventDefault();
      this._advance();
    }
  };

  static styles = [
    base,
    css`
      :host {
        position: absolute;
        inset: 0;
        display: grid;
        place-content: center;
        user-select: none;
      }

      h1 {
        margin-bottom: 1.5rem;
        text-align: center;
        font-family: "The Perfect Christmas";
        font-weight: normal;
        font-size: 22.5vw;
        line-height: 0.75;
      }

      h1.ending {
        font-size: 10rem;
      }

      h2 {
        text-align: center;
        font-size: 1.5rem;
        line-height: 2rem;
        font-weight: 600;
      }

      /* Each cell lays out exactly like the landed name, with an invisible
         subtitle, so the reel stops on the same spot the name then sits. */
      .reel {
        position: absolute;
        inset: 0;
        overflow: hidden;
        container-type: size;
      }

      .zoom {
        position: absolute;
        inset: 0;
      }

      .cell {
        display: grid;
        place-content: center;
        height: 100cqh;
      }

      .cell h2 {
        visibility: hidden;
      }

      .fade {
        animation: fade-in 400ms ease-out;
      }

      @keyframes fade-in {
        from {
          opacity: 0;
        }
      }

      .status {
        position: absolute;
        right: 0;
        bottom: 0;
        left: 0;
        display: flex;
        justify-content: space-between;
        padding: 0.5rem 1rem;
        font-size: 0.75rem;
        line-height: 1rem;
        font-weight: 700;
        background: color-mix(in oklab, var(--slate-950) 60%, transparent);
      }
    `,
  ];
}

customElements.define("the-presenting", ThePresenting);
