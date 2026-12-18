import { LitElement, html, css, nothing } from "lit";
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
import { particles, sampleName, loadFont, paint, layout, EMPTY } from "./particles.js";

/** @typedef {import("../../utils/storage.js").Person} Person */

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

/** what the last draw reveals once every gift is opened */
const ENDING = "Merry Christmas";

/** @typedef {import("./particles.js").Type} Type */

const FAMILY = `"The Perfect Christmas"`;

/** a name: as big as the screen allows, nearly a quarter of its width */
const NAME = /** @type {Type} */ ({
  family: FAMILY,
  size: (box) => box.width * 0.225,
  leading: 0.75,
});

/** the ending, smaller: it has the stats to fit under it */
const ENDING_TYPE = /** @type {Type} */ ({
  family: FAMILY,
  size: () => 10 * parseFloat(getComputedStyle(document.documentElement).fontSize),
  leading: 0.75,
});

/** The round's stats appear under the ending after this long, one at a time. */
const STATS = { delay: 6000, every: 5000 };

const DRAW_KEYS = new Set([" ", "Enter", "ArrowRight"]);

export class ThePresenting extends LitElement {
  static properties = {
    list: { state: true },
    history: { state: true },
    active: { state: true },
    particling: { state: true },
    endingHeight: { state: true },
    stat: { state: true },
  };

  constructor() {
    super();
    this.list = getStorage();
    /** @type {string[]} */
    this.history = [];
    /** @type {string | undefined} uid of the person just drawn */
    this.active = undefined;
    /** whether particles are mid-flight */
    this.particling = false;
    /** @type {{ cancel: () => void } | null} */
    this.particler = null;
    /** the name on the canvas, as particles, ready to blow apart */
    this.shown = EMPTY;
    /** @type {{ text: string, type: Type, width: number, height: number }} the name on the canvas, and the screen size it was drawn for */
    this.shownAs = { text: "", type: NAME, width: 0, height: 0 };
    /** counts reveals, so one that was overtaken while it waited stops */
    this.reveals = 0;
    /** how tall the ending is, to hang the stats under; 0 before it */
    this.endingHeight = 0;
    /** redraws the name when the screen changes size, as in full screen */
    this.resizer = new ResizeObserver(() => this._refit());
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
    this.resizer.observe(this);

    this._draw();
  }

  disconnectedCallback() {
    this.removeEventListener("click", this._advance);
    window.removeEventListener("keydown", this._handleKeydown);
    this.resizer.disconnect();
    this._land();
    clearTimeout(this.statTimer);

    super.disconnectedCallback();
  }

  finaleTemplate() {
    if (!this.endingHeight || this.identity) return nothing;
    // as tall as the ending on the canvas, so the stats hang just under it
    return html`<div class="finale" style="height: ${this.endingHeight}px">
      ${this.stat >= 0
        ? keyed(this.stat, html`<p class="stat">${this.stats[this.stat]}</p>`)
        : nothing}
    </div>`;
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
      <canvas aria-hidden="true"></canvas>
      ${this.finaleTemplate()}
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
      // every gift is opened: the last name blows away and the ending
      // gathers in, the same way every name arrived. Only once, though.
      if (previous) this._reveal(ENDING);
      return;
    }

    // reassign rather than push: Lit compares state by identity, so an
    // in-place mutation would not queue an update
    this.history = [...this.history, this.active];

    const target = this.list.find((i) => i.uid === this.active);

    // never below zero, even if the order and the counts ever disagree
    if (target) target.count = String(Math.max(0, Number(target.count) - 1));

    updateStorage(this.list);
    logDraw(this.active);

    this._reveal(target?.name ?? "");
  }

  /**
   * The name on screen blows apart and `winner` gathers out of it. Every
   * name lives on the canvas: it stays there, as particles, until the next
   * draw blows it apart.
   * @param {string} winner
   */
  async _reveal(winner) {
    const reveal = ++this.reveals;
    this._land();
    await this.updateComplete;
    const canvas = this.canvas;
    if (!canvas) return;
    const type = winner === ENDING && !this.active ? ENDING_TYPE : NAME;
    // the font loads the first time it's used: wait for it, or the name is
    // drawn in the fallback
    await loadFont(winner, type, canvas.getBoundingClientRect());
    // another draw came in while this one waited: it takes over
    if (reveal !== this.reveals) return;
    // measured now, not before the wait: the screen may have changed size
    const box = canvas.getBoundingClientRect();
    // the name on screen, at the size it is now
    this._refit();

    const from = this.shown;
    const to = sampleName(winner, type, box);
    this.shown = to;
    this.shownAs = { text: winner, type, width: box.width, height: box.height };
    this.endingHeight = type === ENDING_TYPE ? this._height(winner, type, box) : 0;

    if (reducedMotion.matches) {
      paint(canvas, to);
      return;
    }
    this.particling = true;
    const run = particles(canvas, from, to);
    this.particler = run;
    run.finished.then(() => run === this.particler && this._land());
  }

  get canvas() {
    const canvas = this.renderRoot.querySelector("canvas");
    return canvas instanceof HTMLCanvasElement ? canvas : null;
  }

  /**
   * How tall a name stands on screen.
   * @param {string} text
   * @param {Type} type
   * @param {DOMRect} box
   */
  _height(text, type, box) {
    const ctx = document.createElement("canvas").getContext("2d");
    if (!ctx) return 0;
    ctx.font = `${type.size(box)}px ${type.family}`;
    return layout(ctx, text, type.size(box), type.leading, box).height;
  }

  /** The screen changed size: the name on it is drawn again to fit. */
  _refit() {
    const canvas = this.canvas;
    if (!canvas || !this.shownAs.text) return;
    const box = canvas.getBoundingClientRect();
    const { text, type, width, height } = this.shownAs;
    if (box.width === width && box.height === height) return;
    this._land();
    this.shown = sampleName(text, type, box);
    this.shownAs = { text, type, width: box.width, height: box.height };
    if (this.endingHeight) this.endingHeight = this._height(text, type, box);
    paint(canvas, this.shown);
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

  /** Stops any particles in flight, and shows the name whole. */
  _land() {
    const flying = this.particler;
    this.particler = null;
    flying?.cancel();
    this.particling = false;
    const canvas = this.canvas;
    if (flying && canvas) paint(canvas, this.shown);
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
        position: absolute;
        inset: 0;
        display: grid;
        place-content: center;
        user-select: none;
      }

      canvas {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        pointer-events: none;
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
