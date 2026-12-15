import { LitElement, html, css, nothing } from "lit";
import { keyed } from "lit/directives/keyed.js";
import { base } from "../../styles/base.js";
import { stackGenerator, getStorage, updateStorage } from "../../utils/index.js";
import "../../components/the-clock.js";

/** @typedef {import("../../utils/storage.js").Person} Person */

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

// The reel: a strip of full-screen names that scrolls up from the current
// name and eases to a stop on the person drawn. Every name sits at a fixed
// spot on the strip and the whole strip moves as one, so the only motion is a
// single smooth scroll. Tune the feel here.
const REEL = {
  /** names the reel travels through: the current name ... the winner */
  length: 10,
  duration: 4200,
  /**
   * Eases in from rest and out to a long, gentle stop.
   *
   * Names look alike to the eye, so if the reel moves close to a whole name
   * per frame, the wagon-wheel effect makes it look like it's running
   * backwards. Keep it under about a quarter of a name per frame on a 30fps
   * TV. These settings peak at 0.26 (0.13 at 60fps). More names, tighter
   * spacing or a shorter duration all raise that.
   */
  easing: "cubic-bezier(0.4, 0, 0.2, 1)",
  /** motion blur at top speed; it ramps up and clears before the stop */
  blur: 10,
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
    /**
     * @type {{ name: string, y: number }[] | null} names on the reel while
     * it's spinning, and where each sits on the strip (px from the start)
     */
    this.reel = null;
    /** subtitle of the name the reel starts from, fading as it leaves */
    this.leavingSubtitle = "";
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
        <div class="strip">
          ${(this.reel ?? []).map(
            ({ name, y }, i) =>
              html`<div class="cell" style="transform: translateY(${y}px)">
                <h1>${name || html`&nbsp;`}</h1>
                ${i === REEL.padding && this.leavingSubtitle
                  ? html`<h2 class="leaving">${this.leavingSubtitle}</h2>`
                  : html`<h2>&nbsp;</h2>`}
              </div>`,
          )}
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
    const previous = this.identity;
    this.active = this.stack.next().value ?? undefined;

    if (this.active == null) return;

    // reassign rather than push: Lit compares state by identity, so an
    // in-place mutation would not queue an update
    this.history = [...this.history, this.active];

    const target = this.list.find((i) => i.uid === this.active);

    if (target) target.count = String(Number(target.count) - 1);

    updateStorage(this.list);

    this._reveal(target?.name ?? "", previous);
  }

  /**
   * @param {string} winner
   * @param {Person | undefined} previous the person on screen before this draw
   */
  async _reveal(winner, previous) {
    // only names still in play, plus whoever was just drawn (who may be on 0
    // now): people who are done don't spin past
    const inPlay = this.list.filter((p) => Number(p.count) > 0 || p.uid === this.active);
    const names = inPlay.map((p) => p.name);

    // Always spin, even with one name left: the same person twice in a row
    // still needs to look like a fresh draw.
    if (reducedMotion.matches || !winner) {
      this.landedFromReel = false;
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
      return pool[Math.floor(Math.random() * pool.length)];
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

    // Lay the names out on the strip: a full screen apart at the start and
    // at the winner (and in the padding), closing toward the tightest gap in
    // between. The tightest gap is the share of the screen asked for, but
    // never so tight that one name runs into the next (an h1 is 22.5vw with
    // a 0.75 line height).
    const h = this.clientHeight;
    const textHeight = window.innerWidth * 0.225 * 0.75;
    const tight = Math.min(h, Math.max(h * REEL.spacing, textHeight * 1.25));
    const closeness = (/** @type {number} */ d) => 1 / (1 + (d / REEL.spread) ** 2);

    /** @type {number[]} */
    const ys = [0];
    for (let k = 0; k < reelNames.length - 1; k++) {
      const between = k >= first && k < last;
      const open = Math.max(closeness(k + 0.5 - first), closeness(last - (k + 0.5)));
      ys.push(ys[k] + (between ? tight + (h - tight) * open : h));
    }
    const origin = ys[first];

    this.leavingSubtitle = previous ? this.subtitle(previous) : "";
    this.reel = reelNames.map((name, i) => ({ name, y: ys[i] - origin }));
    this.landedFromReel = true;
    await this.updateComplete;

    const viewport = this.renderRoot.querySelector(".reel");
    const strip = this.renderRoot.querySelector(".strip");
    if (!(viewport instanceof HTMLElement) || !(strip instanceof HTMLElement)) return;

    const distance = ys[last] - origin;
    const timing = { duration, fill: /** @type {const} */ ("forwards") };

    this.spin = [
      strip.animate(
        [{ transform: "translateY(0)" }, { transform: `translateY(-${distance}px)` }],
        { ...timing, easing: REEL.easing },
      ),
      // blur builds with the speed and has cleared before the stop
      viewport.animate(
        [
          { filter: "blur(0)", easing: "ease-in" },
          { filter: `blur(${REEL.blur}px)`, offset: 0.35, easing: "ease-out" },
          { filter: "blur(0)", offset: 0.8 },
          { filter: "blur(0)" },
        ],
        timing,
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

      /* The strip scrolls as one piece. Each cell is a full-screen box laid
         out exactly like the landed name (with an invisible subtitle), placed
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

      .cell h2 {
        visibility: hidden;
      }

      .cell h2.leaving {
        visibility: visible;
        animation: fade-out 300ms ease-out forwards;
      }

      @keyframes fade-out {
        to {
          opacity: 0;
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
