import { LitElement, html, css, nothing, unsafeCSS } from "lit";
import { keyed } from "lit/directives/keyed.js";
import { base } from "../../styles/base.js";
import {
  stackGenerator,
  getStorage,
  updateStorage,
  getSettings,
  isKid,
  logDraw,
  logSkip,
  getHistory,
  roundStats,
} from "../../utils/index.js";
import "../../components/the-clock.js";
import { particles, sampleText, loadFont, PARTICLES } from "./particles.js";

/** @typedef {import("../../utils/storage.js").Person} Person */

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

/** what the last draw reveals once every gift is opened */
const ENDING = "Merry Christmas";

/** The round's stats appear under the ending after this long, one at a time. */
const STATS = { delay: 6000, every: 5000 };

const DRAW_KEYS = new Set([" ", "Enter", "ArrowRight"]);

export class ThePresenting extends LitElement {
  static properties = {
    list: { state: true },
    history: { state: true },
    active: { state: true },
    particling: { state: true },
    settling: { state: true },
    stat: { state: true },
  };

  constructor() {
    super();
    this.list = getStorage();
    /** @type {string[]} */
    this.history = [];
    /** @type {string | undefined} uid of the person just drawn */
    this.active = undefined;
    /** whether particles are drawing the name in, over the hidden landed name */
    this.particling = false;
    /** whether the real name is fading in over the gathered particles */
    this.settling = false;
    /** @type {{ cancel: () => void } | null} */
    this.particler = null;
    /** @type {ReturnType<typeof setTimeout> | undefined} */
    this.settleTimer = undefined;
    /** whether the name on screen fades in, instead of gathering from particles */
    this.fadeIn = true;
    /** @type {string[]} uids still to draw, next first */
    this.order = [...stackGenerator()];
    /** draws so far, skips included: keys each name's entrance */
    this.draws = 0;
    this.total = 0;
    /** @type {Person | undefined} the person on screen, if removed mid-game */
    this.gone = undefined;
    /** @type {string[]} the round's stats, worked out when the ending lands */
    this.stats = [];
    /** which stat is showing under the ending; -1 before the first */
    this.stat = -1;
    /** @type {ReturnType<typeof setTimeout> | undefined} */
    this.statTimer = undefined;
    this.statsStarted = false;
  }

  get identity() {
    return (
      this.list.find((i) => i.uid === this.active) ??
      (this.gone?.uid === this.active ? this.gone : undefined)
    );
  }

  get revealing() {
    return this.particling;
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
    this._land();
    clearTimeout(this.statTimer);

    super.disconnectedCallback();
  }

  titleTemplate() {
    // particles draw the name in over the real one, laid out but hidden
    const ghost = this.particling && !this.settling ? "ghost" : "";

    const person = this.identity;

    if (person == null) {
      return html`<div class="finale">
        <h1 class="ending ${this.fadeIn ? "fade" : ""} ${ghost}">${ENDING}</h1>
        ${this.stat >= 0
          ? keyed(this.stat, html`<p class="stat">${this.stats[this.stat]}</p>`)
          : nothing}
      </div>`;
    }

    // keyed on the draw number so the element, and its entrance animation,
    // is fresh for every draw
    return keyed(
      this.draws,
      html`<h1 class="${this.fadeIn ? "fade" : ""} ${ghost}">${person.name}</h1>`,
    );
  }

  /** @param {Map<string, unknown>} changed */
  updated(changed) {
    super.updated(changed);
    // the ending has landed: start the stats, once
    const ended = !this.revealing && !this.identity && this.history.length > 0;
    if (ended && !this.statsStarted) {
      this.statsStarted = true;
      const year = new Date().getFullYear();
      this.stats = roundStats(
        getHistory(String(year)),
        this.list,
        getSettings().kidsAge,
        getHistory(String(year - 1)),
      );
      if (this.stats.length) this.statTimer = setTimeout(this._nextStat, STATS.delay);
    }
  }

  _nextStat = () => {
    this.stat = (this.stat + 1) % this.stats.length;
    this.statTimer = setTimeout(this._nextStat, STATS.every);
  };

  announcement() {
    if (this.revealing) return "";
    const person = this.identity;
    if (person == null) return this.history.length ? "All gifts opened. Merry Christmas!" : "";
    return person.name;
  }

  clockTemplate() {
    return html`<div class="status">
      <the-clock></the-clock>
      <span>${this.history.length}/${this.total}</span>
    </div>`;
  }

  render() {
    return html`
      ${this.titleTemplate()}
      ${this.particling ? html`<canvas
            class="particles ${this.settling ? "settled" : ""}"
            aria-hidden="true"
          ></canvas>` : nothing}
      ${this.clockTemplate()}
      <p class="visually-hidden" aria-live="polite">${this.announcement() || nothing}</p>
    `;
  }

  end() {
    this.dispatchEvent(new CustomEvent("end"));
  }

  /** Skips the particles to the landed name, otherwise draws the next person. */
  _advance = () => {
    if (this.revealing) {
      this._land();
    } else {
      this._draw();
    }
  };

  _draw() {
    const previous = this.identity;
    this.active = this.order.shift();
    this.draws += 1;
    this._announce();

    if (this.active == null) {
      // every gift is opened: the last name scrolls away and the ending
      // scrolls in, the same way every name arrived. Only once, though.
      if (previous) this._reveal(ENDING, previous);
      return;
    }

    // reassign rather than push: Lit compares state by identity, so an
    // in-place mutation would not queue an update
    this.history = [...this.history, this.active];

    const target = this.list.find((i) => i.uid === this.active);

    if (target) target.count = String(Number(target.count) - 1);

    updateStorage(this.list);
    logDraw(this.active);

    this._reveal(target?.name ?? "", previous);
  }

  /**
   * @param {string} winner
   * @param {Person | undefined} previous the person on screen before this draw
   */
  async _reveal(winner, previous) {
    if (reducedMotion.matches || !winner) {
      this.fadeIn = true;
      return;
    }

    // the name on screen now, read before it's replaced
    const box = this.getBoundingClientRect();
    const shown = this.renderRoot.querySelector("h1");
    const from = previous && shown ? sampleText(shown, box) : [];
    this.fadeIn = false;
    this.particling = true;
    this.settling = false;
    await this.updateComplete;
    const name = this.renderRoot.querySelector("h1");
    const canvas = this.renderRoot.querySelector("canvas.particles");
    if (!name || !(canvas instanceof HTMLCanvasElement)) return;
    // the name's font loads the first time it's used: wait for it, or the
    // particles gather into the fallback font
    await loadFont(name);
    if (!this.particling) return;
    const run = particles(canvas, from, sampleText(name, box));
    this.particler = run;
    // the real name fades in over the gathered particles, so the dots never
    // show on their own
    this.settleTimer = setTimeout(() => {
      if (run === this.particler) this.settling = true;
    }, PARTICLES.duration - PARTICLES.settle);
    run.finished.then(() => run === this.particler && this._land());
  }

  /**
   * The person just drawn isn't here: their gift goes back, they come up
   * again later in their own group (never straight away, unless they're all
   * that's left), and the next person is drawn.
   */
  skip() {
    const person = this.list.find((p) => p.uid === this.active);
    if (!person) return;
    this._land();

    person.count = String(Number(person.count) + 1);
    updateStorage(this.list);
    logSkip();
    this.history = this.history.slice(0, -1);

    // all their turns, the returned one included, go back in after the next
    // draw, so skipping someone doesn't bring them straight back up
    const turns = this.order.filter((uid) => uid === person.uid).length + 1;
    this.order = this.order.filter((uid) => uid !== person.uid);

    const { kidsAge } = getSettings();
    const kid = isKid(person, kidsAge);
    for (let t = 0; t < turns; t++) {
      let groupEnd = 0;
      this.order.forEach((uid, i) => {
        const other = this.list.find((p) => p.uid === uid);
        if (other && isKid(other, kidsAge) === kid) groupEnd = i + 1;
      });
      const hi = Math.max(Math.min(1, this.order.length), groupEnd);
      const lo = Math.min(2, hi);
      const spots = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
      // where possible, not right beside another of their own turns
      const apart = spots.filter(
        (i) => this.order[i - 1] !== person.uid && this.order[i] !== person.uid,
      );
      const pool = apart.length ? apart : spots;
      this.order.splice(pool[Math.floor(Math.random() * pool.length)], 0, person.uid);
    }

    this._draw();
  }

  /**
   * Counts or people changed mid-game (from the menu or a phone): re-read
   * them, and re-deal what's left of the draw order from the new counts. The
   * person on screen stays on screen, even if they were just removed.
   */
  recount() {
    const shown = this.identity;
    this.list = getStorage();
    this.gone = shown && !this.list.some((p) => p.uid === shown.uid) ? shown : undefined;
    this.order = [...stackGenerator(this.active)];
    this.total = this.history.length + this.order.length;
    this._announce();
  }

  /** Tells the app who's up, so the menu can offer to skip them. */
  _announce() {
    this.dispatchEvent(new CustomEvent("draw", { detail: this.identity?.name }));
  }

  _land() {
    clearTimeout(this.settleTimer);
    const flying = this.particler;
    this.particler = null;
    flying?.cancel();
    this.settling = false;
    this.particling = false;
  }

  /** @param {KeyboardEvent} e */
  _handleKeydown = (e) => {
    // keys inside an open dialog (the menu's history) are the dialog's own
    if (e.composedPath().some((el) => el instanceof HTMLDialogElement)) return;
    if (e.key === "Escape") {
      this.end();
    } else if (DRAW_KEYS.has(e.key)) {
      // a button tabbed to (the menu and its items) keeps its own Enter/Space.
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
        --settle: ${unsafeCSS(PARTICLES.settle)}ms;
        position: absolute;
        inset: 0;
        display: grid;
        place-content: center;
        user-select: none;
      }

      h1 {
        text-align: center;
        font-family: "The Perfect Christmas";
        font-weight: normal;
        font-size: 22.5vw;
        line-height: 0.75;
      }

      /* laid out but unseen while particles gather it, then faded in over them */
      .ghost {
        opacity: 0;
      }

      h1 {
        transition: opacity var(--settle) ease-out;
      }

      .particles {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        pointer-events: none;
        transition: opacity calc(var(--settle) * 0.8) linear;
      }

      /* the particles fade out as the name fades in over them */
      .particles.settled {
        opacity: 0;
      }

      h1.ending {
        font-size: 10rem;
      }

      /* the stats sit under the ending without moving it off centre */
      .finale {
        position: relative;
      }

      .stat {
        position: absolute;
        top: 100%;
        left: 50%;
        width: max-content;
        max-width: 90vw;
        margin-top: 2.5rem;
        font-size: 2rem;
        font-weight: 700;
        letter-spacing: var(--tracking-tight);
        color: white;
        text-shadow: 0 2px 12px rgb(0 0 0 / 0.45);
        text-align: center;
        text-wrap: balance;
        transform: translateX(-50%);
        animation: stat-in 600ms ease-out;
      }

      @keyframes stat-in {
        from {
          opacity: 0;
          transform: translate(-50%, 0.75rem);
        }
      }

      @media (prefers-reduced-motion: reduce) {
        .stat {
          animation-name: fade-in;
        }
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
