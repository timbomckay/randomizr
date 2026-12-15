import { LitElement, html, css, nothing } from "lit";
import { keyed } from "lit/directives/keyed.js";
import { base } from "../../styles/base.js";
import { stackGenerator, getStorage, updateStorage } from "../../utils/index.js";
import "../../components/the-clock.js";

/** @typedef {import("../../utils/storage.js").Person} Person */

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

// The reel places every name from --pos (which name is centred, fractionally)
// and --gap (the distance between names, worked out from --pos in the
// styles). --pos is animated, so it has to be registered as a typed property,
// and registration is page-wide, so it happens here rather than in the styles.
const canAnimateReel = "registerProperty" in CSS;
if (canAnimateReel) {
  try {
    CSS.registerProperty({ name: "--pos", syntax: "<number>", inherits: true, initialValue: "0" });
  } catch {
    // already registered (a hot reload)
  }
}

// The reel: a column of full-screen names that scrolls up from the current
// name and eases to a stop on the person drawn. Tune the feel here.
const REEL = {
  /** names the reel travels through: the current name ... the winner */
  length: 10,
  duration: 3800,
  /**
   * Eases in from rest and out to a long, gentle stop.
   *
   * Every name is one screen tall, so if the reel moves close to a whole
   * name per frame, the wagon-wheel effect makes it look like it's running
   * backwards. Keep the top speed under about a quarter of a name per frame
   * on a 30fps TV (~7.5 names a second). These settings peak at 7.4/s.
   * More names or a shorter duration both raise that.
   */
  easing: "cubic-bezier(0.45, 0, 0.15, 1)",
  /** motion blur at top speed; it ramps up and clears before the stop */
  blur: 10,
  /**
   * Space between names when the reel is far from both the start and the
   * winner, as a share of the screen height. It's never tighter than the
   * text. Names stay full size.
   */
  spacing: 0.4,
  /**
   * How gradually the spacing opens back up near the start and the winner,
   * in names. The gap follows the reel's position rather than a clock, which
   * keeps the landing from stalling or lurching; below about 2 it can lurch.
   * In practice, spacing 0.4 with spread 2 tightens to about half a screen
   * mid-spin.
   */
  spread: 2,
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
    /** @type {string[] | null} names on the reel while it's spinning */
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
        ${(this.reel ?? []).map(
          (name, i) =>
            html`<div class="cell" style="--i: ${i}">
              <h1>${name}</h1>
              ${i === REEL.padding && this.leavingSubtitle
                ? html`<h2 class="leaving">${this.leavingSubtitle}</h2>`
                : html`<h2>&nbsp;</h2>`}
            </div>`,
        )}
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
    if (reducedMotion.matches || !canAnimateReel || !winner) {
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
    // the reel starts; then random names, never the same twice in a row where
    // there's a choice, ending on the winner. Padding sits above and below.
    const start = previous?.name ?? pick(undefined);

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

    const reel = [...run];
    for (let i = 0; i < REEL.padding; i++) {
      reel.unshift(pick(reel[0]));
      reel.push(pick(reel.at(-1)));
    }

    const first = REEL.padding;
    const last = REEL.padding + length - 1;

    this.leavingSubtitle = previous ? this.subtitle(previous) : "";
    this.reel = reel;
    this.landedFromReel = true;
    await this.updateComplete;

    const viewport = this.renderRoot.querySelector(".reel");
    const text = this.renderRoot.querySelector(".cell h1");
    if (!(viewport instanceof HTMLElement) || !(text instanceof HTMLElement)) return;

    const h = viewport.clientHeight;
    // tightest gap: the share of the screen asked for, but never so tight
    // that one name runs into the next
    const tight = Math.min(h, Math.max(h * REEL.spacing, text.offsetHeight * 1.25));

    viewport.style.setProperty("--first", String(first));
    viewport.style.setProperty("--last", String(last));
    viewport.style.setProperty("--full", `${h}px`);
    viewport.style.setProperty("--tight", `${tight}px`);
    viewport.style.setProperty("--spread", String(REEL.spread));

    const timing = { duration, fill: /** @type {const} */ ("forwards") };

    this.spin = [
      viewport.animate([{ "--pos": first }, { "--pos": last }], {
        ...timing,
        easing: REEL.easing,
      }),
      // blur builds with the speed and has cleared before the stop
      viewport.animate(
        [
          { filter: "blur(0)", easing: "ease-in" },
          { filter: `blur(${REEL.blur}px)`, offset: 0.3, easing: "ease-out" },
          { filter: "blur(0)", offset: 0.8 },
          { filter: "blur(0)" },
        ],
        timing,
      ),
    ];

    // first draw: nothing was on screen, so fade the reel in
    if (!previous) {
      this.spin.push(viewport.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400 }));
    }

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
      }

      /* --gap follows --pos: a full screen apart at the start name and at
         the winner, closing toward --tight in between. f(d) = 1/(1+(d/s)^2)
         of the distance d to each end, and the larger of the two wins. */
      .reel {
        --d0: calc((var(--pos) - var(--first)) / var(--spread));
        --d1: calc((var(--last) - var(--pos)) / var(--spread));
        --gap: calc(
          var(--tight) +
            (var(--full) - var(--tight)) *
            max(1 / (1 + var(--d0) * var(--d0)), 1 / (1 + var(--d1) * var(--d1)))
        );
      }

      /* Every cell sits on the centre line and is shifted by how far its
         index is from --pos, times --gap. At a whole --pos the gap is a full
         screen, so the centred cell lays out exactly like the landed name. */
      .cell {
        position: absolute;
        inset: 0;
        display: grid;
        place-content: center;
        transform: translateY(calc((var(--i) - var(--pos)) * var(--gap)));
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
