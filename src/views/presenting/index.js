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
import { scramble } from "./scramble.js";
import { particles, sampleText } from "./particles.js";

/** @typedef {import("../../utils/storage.js").Person} Person */

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

/**
 * How a draw is revealed: "particles" (the last name blows apart and the
 * next gathers out of the swirl), "scramble" (letters flicker through
 * Christmas fonts and lock in from the middle) or "reel" (names scroll up to
 * a stop). Trying them out; whichever lose get deleted.
 * @type {"particles" | "scramble" | "reel"}
 */
const REVEAL = "particles";

// The reel: a strip of full-screen names that scrolls up from the current
// name and eases to a stop on the person drawn. Every name sits at a fixed
// spot on the strip and the whole strip moves as one, so the only motion is a
// single smooth scroll. Tune the feel here.
const REEL = {
  /** names the reel travels through: the current name ... the winner */
  length: 13,
  duration: 3400,
  /**
   * The motion is set by how fast names pass the middle of the screen, the
   * speed the eye actually reads, like a prize wheel: it speeds up smoothly
   * for this share of the time, then slows at a steady rate to a gentle stop.
   *
   * Names look alike to the eye, so if the reel moves close to a whole name
   * per frame, the wagon-wheel effect makes it look like it's running
   * backwards. Keep it under about a quarter of a name per frame on a 30fps
   * TV. The top speed is 2 × (length - 1) / duration: 7.1 names a second
   * here, 0.24 per frame at 30fps.
   */
  speedUp: 0.2,
  /**
   * Focus, as in a scroll highlight: the name crossing the middle of the
   * screen is sharp and bright, and names dim and blur the further they are
   * from it, fully by `focusRange` of a screen away. At the stop the names
   * either side are a full screen off, so the winner is alone on screen.
   */
  focusRange: 0.5,
  /** how dim a name out of focus gets (0 is invisible) */
  dim: 0.2,
  /** how blurred a name out of focus gets, in px */
  focusBlur: 8,
  /**
   * extra motion blur on every name at top speed, gone well before the stop;
   * it also hides the wagon-wheel effect
   */
  blur: 6,
  /**
   * Space between names mid-spin, as a share of the screen height. Names are
   * a full screen apart at the start and at the winner, closing up in
   * between. It's never tighter than the text. Names stay full size.
   */
  spacing: 0.4,
  /** how many names it takes for the spacing to close up from either end */
  spread: 1.5,
  /** extra names above the start and below the winner, seen mid-spin */
  padding: 2,
};

/**
 * How far through the reel (0 to 1, in names) at time t (0 to 1): speed rises
 * along a smoothstep for the first `up` of the time, then falls in a straight
 * line to zero, so the names-per-second the eye sees climbs smoothly and then
 * eases down at a steady rate.
 * @param {number} t
 * @param {number} up
 */
function wheel(t, up) {
  t = Math.min(1, Math.max(0, t));
  // area under the speed curve, so the result ends at exactly 1
  const area = up / 2 + (1 - up) / 2;
  if (t <= up) {
    const u = t / up;
    return (up * (u ** 3 - u ** 4 / 2)) / area;
  }
  const u = (t - up) / (1 - up);
  return (up / 2 + (1 - up) * (u - (u * u) / 2)) / area;
}

/** what the reel lands on once every gift is opened */
const ENDING = "Merry Christmas";

/** The round's stats appear under the ending after this long, one at a time. */
const STATS = { delay: 6000, every: 5000 };

const DRAW_KEYS = new Set([" ", "Enter", "ArrowRight"]);

export class ThePresenting extends LitElement {
  static properties = {
    list: { state: true },
    history: { state: true },
    active: { state: true },
    reel: { state: true },
    scrambling: { state: true },
    particling: { state: true },
    stat: { state: true },
  };

  constructor() {
    super();
    this.list = getStorage();
    /** @type {string[]} */
    this.history = [];
    /** @type {string | undefined} uid of the person just drawn */
    this.active = undefined;
    /**
     * @type {{ name: string, y: number }[] | null} names on the reel while
     * it's spinning, and where each sits on the strip (px from the start)
     */
    this.reel = null;
    /** @type {{ winner: string } | null} the name being scrambled to, mid-reveal */
    this.scrambling = null;
    /** @type {{ cancel: () => void } | null} */
    this.scrambler = null;
    /** whether particles are drawing the name in, over the hidden landed name */
    this.particling = false;
    /** @type {{ cancel: () => void } | null} */
    this.particler = null;
    /** index of the reel cell that holds the ending, if the reel ends on it */
    this.endingCell = -1;
    /** @type {(t: number) => void} applies the reel's focus at a point in the spin */
    this._paintFocus = () => {};
    /** @type {Animation[]} */
    this.spin = [];
    /** whether the last draw landed off the reel, or should fade in */
    this.landedFromReel = false;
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
    return this.reel != null || this.scrambling != null || this.particling;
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
    clearTimeout(this.statTimer);

    super.disconnectedCallback();
  }

  reelTemplate() {
    return html`
      <div class="reel" aria-hidden="true">
        <div class="strip">
          ${(this.reel ?? []).map(
            ({ name, y }, i) =>
              html`<div class="cell" style="transform: translateY(${y}px)">
                <h1 class=${i === this.endingCell ? "ending" : ""}>${name || html`&nbsp;`}</h1>
              </div>`,
          )}
        </div>
      </div>
    `;
  }

  titleTemplate() {
    if (this.scrambling) {
      const ending = this.scrambling.winner === ENDING && !this.active;
      return html`<h1 class="scramble ${ending ? "ending" : ""}" aria-hidden="true"></h1>`;
    }
    if (this.reel) return this.reelTemplate();
    // particles draw the name in over the real one, laid out but hidden
    const ghost = this.particling ? "ghost" : "";

    const person = this.identity;

    if (person == null) {
      return html`<div class="finale">
        <h1 class="ending ${this.landedFromReel ? "" : "fade"} ${ghost}">${ENDING}</h1>
        ${this.stat >= 0
          ? keyed(this.stat, html`<p class="stat">${this.stats[this.stat]}</p>`)
          : nothing}
      </div>`;
    }

    // keyed on the draw number so the element, and its entrance animation,
    // is fresh for every draw
    return keyed(
      this.draws,
      html`<h1 class="${this.landedFromReel ? "" : "fade"} ${ghost}">${person.name}</h1>`,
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
      ${this.particling ? html`<canvas class="particles" aria-hidden="true"></canvas>` : nothing}
      ${this.clockTemplate()}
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
    // only names still in play, plus whoever was just drawn (who may be on 0
    // now): people who are done don't spin past. With kids first, only the
    // winner's own group spins: a grown-up who can't win yet doesn't either.
    const drawn = this.list.find((p) => p.uid === this.active);
    const { kidsAge } = getSettings();
    const sameGroup = (/** @type {Person} */ p) =>
      !drawn || isKid(p, kidsAge) === isKid(drawn, kidsAge);
    const inPlay = this.list.filter(
      (p) => (Number(p.count) > 0 || p.uid === this.active) && sameGroup(p),
    );
    const names = inPlay.map((p) => p.name);

    // Always spin, even with one name left: the same person twice in a row
    // still needs to look like a fresh draw.
    if (reducedMotion.matches || !winner) {
      this.landedFromReel = false;
      return;
    }

    if (REVEAL === "particles") {
      // the name on screen now, read before it's replaced
      const box = this.getBoundingClientRect();
      const shown = this.renderRoot.querySelector("h1");
      const from = previous && shown ? sampleText(shown, box) : [];
      this.landedFromReel = true;
      this.particling = true;
      await this.updateComplete;
      const name = this.renderRoot.querySelector("h1");
      const canvas = this.renderRoot.querySelector("canvas.particles");
      if (!name || !(canvas instanceof HTMLCanvasElement)) return;
      const run = particles(canvas, from, sampleText(name, box));
      this.particler = run;
      run.finished.then(() => run === this.particler && this._land());
      return;
    }

    if (REVEAL === "scramble") {
      this.landedFromReel = true;
      this.scrambling = { winner };
      await this.updateComplete;
      const el = this.renderRoot.querySelector("h1.scramble");
      if (!(el instanceof HTMLElement)) return;
      const run = scramble(el, winner, names.length ? names : [winner]);
      this.scrambler = run;
      run.finished.then(() => run === this.scrambler && this._land());
      return;
    }

    // Near the end there are only a few gifts left to draw from, so the reel
    // gets shorter and slower: the very last gift is a slow glide from the
    // current name to the final one.
    const giftsLeft = inPlay.reduce((sum, p) => sum + Math.max(0, Number(p.count)), 0) + 1;
    let length = Math.max(2, Math.min(REEL.length, giftsLeft + 1));

    /**
     * A random name in play, avoiding the given neighbours where possible.
     * @param {...(string | undefined)} not
     */
    const pick = (...not) => {
      const options = names.filter((n) => !not.includes(n));
      const from = options.length ? options : names.filter((n) => n !== not[0]);
      const pool = from.length ? from : names;
      // nobody left in play (the ending): blank space
      return pool[Math.floor(Math.random() * pool.length)] ?? "";
    };

    // the run starts on whoever is on screen now, so nothing vanishes when
    // the reel starts; on the first draw it starts blank, so the first name
    // rises from the bottom of an empty screen. Then random names, never the
    // same twice in a row where there's a choice, ending on the winner.
    const start = previous?.name ?? "";

    // With exactly two names to alternate between, the reel only lands on
    // the winner without a repeat if its length suits where it starts:
    // Ben → Alice → Ben works in 3, not in 4. Nudge the length by one.
    const pool = new Set(names);
    if (pool.size === 2 && pool.has(start) && (start === winner) !== ((length - 1) % 2 === 0)) {
      length += length < REEL.length ? 1 : -1;
    }
    const duration = REEL.duration * (0.6 + (0.4 * (length - 1)) / (REEL.length - 1));

    // built backwards from the winner, so each name only has to differ from
    // the one after it, and the first from the start too
    /** @type {string[]} */
    const run = Array(length);
    run[0] = start;
    run[length - 1] = winner;
    for (let i = length - 2; i >= 1; i--) {
      run[i] = i === 1 ? pick(run[i + 1], start) : pick(run[i + 1]);
    }

    // padding above the start (blank on the first draw) and below the winner
    const reelNames = [...run];
    for (let i = 0; i < REEL.padding; i++) {
      reelNames.unshift(previous ? pick(reelNames[0]) : "");
      reelNames.push(pick(reelNames.at(-1)));
    }

    const first = REEL.padding;
    const last = REEL.padding + length - 1;
    this.endingCell = winner === ENDING && !this.active ? last : -1;

    // Lay the names out on the strip: a full screen apart at the start and
    // at the winner (and in the padding), closing toward the tightest gap in
    // between. The tightest gap is the share of the screen asked for, but
    // never so tight that one name runs into the next (an h1 is 22.5vw with
    // a 0.75 line height). The gap changes smoothly along the strip, not in
    // steps from name to name, so the scroll speed has no kinks in it.
    const h = this.clientHeight;
    const textHeight = window.innerWidth * 0.225 * 0.75;
    const tight = Math.min(h, Math.max(h * REEL.spacing, textHeight * 1.25));
    const closeness = (/** @type {number} */ d) => 1 / (1 + (d / REEL.spread) ** 2);
    const gapAt = (/** @type {number} */ x) =>
      x <= first || x >= last
        ? h
        : tight + (h - tight) * Math.max(closeness(x - first), closeness(last - x));

    // position along the strip at every 1/STEPS of a name
    const STEPS = 40;
    /** @type {number[]} */
    const along = [0];
    for (let j = 1; j <= (reelNames.length - 1) * STEPS; j++) {
      along.push(along[j - 1] + gapAt((j - 0.5) / STEPS) / STEPS);
    }
    const at = (/** @type {number} */ x) => {
      const j = Math.min(along.length - 2, Math.floor(x * STEPS));
      return along[j] + (along[j + 1] - along[j]) * (x * STEPS - j);
    };
    const origin = at(first);

    this.reel = reelNames.map((name, i) => ({ name, y: at(i) - origin }));
    this.landedFromReel = true;
    await this.updateComplete;

    const strip = this.renderRoot.querySelector(".strip");
    if (!(strip instanceof HTMLElement)) return;

    // Keyframes sampled from the wheel curve, in names, then turned into
    // pixels along the strip: the speed the eye reads follows the curve
    // exactly, wherever the names are bunched or spread.
    const FRAMES = 120;
    const scroll = Array.from({ length: FRAMES + 1 }, (_, i) => {
      const x = first + wheel(i / FRAMES, REEL.speedUp) * (last - first);
      return { transform: `translateY(${-(at(x) - origin)}px)` };
    });
    const timing = { duration, fill: /** @type {const} */ ("forwards") };

    this.spin = [strip.animate(scroll, timing)];
    const spin = this.spin;

    // Focus is worked out per frame from the spin's own clock, so it always
    // matches where the strip is drawn. Names more than a screen and a half
    // away are off screen and skipped.
    const cells = [...this.renderRoot.querySelectorAll(".cell")].filter(
      (c) => c instanceof HTMLElement,
    );
    const ys = this.reel.map((c) => c.y);
    /** @param {number} t time through the spin, 0 to 1 */
    this._paintFocus = (t) => {
      const offset = at(first + wheel(t, REEL.speedUp) * (last - first)) - origin;
      // speed as a share of top speed, squared so the motion blur clears early
      const speed =
        t <= REEL.speedUp
          ? 3 * (t / REEL.speedUp) ** 2 - 2 * (t / REEL.speedUp) ** 3
          : 1 - (t - REEL.speedUp) / (1 - REEL.speedUp);
      const motion = REEL.blur * Math.max(0, speed) ** 2;
      cells.forEach((cell, i) => {
        const away = Math.abs(ys[i] - offset) / h;
        if (away > 1.5) return;
        const u = Math.min(1, away / REEL.focusRange);
        cell.style.opacity = String(1 - (1 - REEL.dim) * u);
        const blur = Math.max(REEL.focusBlur * u, motion);
        cell.style.filter = blur > 0.1 ? `blur(${blur.toFixed(1)}px)` : "";
      });
    };
    const paint = () => {
      if (spin !== this.spin) return;
      this._paintFocus(Number(spin[0].currentTime ?? 0) / duration);
      requestAnimationFrame(paint);
    };
    paint();

    // a cancelled spin rejects, and a skipped one has already landed
    spin[0].finished.then(() => spin === this.spin && this._land()).catch(() => {});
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
    this.spin.forEach((a) => a.cancel());
    this.spin = [];
    this.reel = null;
    const run = this.scrambler;
    this.scrambler = null;
    run?.cancel();
    this.scrambling = null;
    const flying = this.particler;
    this.particler = null;
    flying?.cancel();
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

      /* the letters change width as they flicker; keep the line centred */
      h1.scramble {
        white-space: pre-wrap;
      }

      .ghost {
        visibility: hidden;
      }

      .particles {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        pointer-events: none;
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

      /* The strip scrolls as one piece. Each cell is a full-screen box laid
         out exactly like the landed name, placed
         along the strip by its own translateY, so the cell at 0 sits on the
         same spot the name then lands on. */
      .reel {
        position: absolute;
        inset: 0;
        overflow: hidden;
      }

      .strip {
        position: absolute;
        inset: 0;
        will-change: transform;
      }

      .cell {
        position: absolute;
        inset: 0;
        display: grid;
        place-content: center;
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
