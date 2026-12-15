import { LitElement, html, css, nothing } from "lit";
import { keyed } from "lit/directives/keyed.js";
import { base } from "../../styles/base.js";
import { stackGenerator, getStorage, updateStorage } from "../../utils/index.js";
import "../../components/the-clock.js";

/** @typedef {import("../../utils/storage.js").Person} Person */

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

// Delay before each flicker frame: starts fast and slows into the landing,
// about 1.2s in all.
const FLICKER_DELAYS = Array.from({ length: 15 }, (_, i) => 40 + i * 6);

const DRAW_KEYS = new Set([" ", "Enter", "ArrowRight"]);

export class ThePresenting extends LitElement {
  static properties = {
    list: { state: true },
    history: { state: true },
    active: { state: true },
    flickerName: { state: true },
  };

  constructor() {
    super();
    this.list = getStorage();
    /** @type {string[]} */
    this.history = [];
    /** @type {string | undefined} uid of the person just drawn */
    this.active = undefined;
    /** @type {string | null} name shown while the reveal is running */
    this.flickerName = null;
    /** @type {ReturnType<typeof setTimeout> | undefined} */
    this.flickerTimer = undefined;
    this.stack = stackGenerator();
    this.total = 0;
  }

  get identity() {
    return this.list.find((i) => i.uid === this.active);
  }

  get revealing() {
    return this.flickerName != null;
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
    clearTimeout(this.flickerTimer);

    super.disconnectedCallback();
  }

  titleTemplate() {
    if (this.revealing) {
      return html`
        <h1 class="flicker" aria-hidden="true">${this.flickerName}</h1>
        <h2 class="placeholder" aria-hidden="true">&nbsp;</h2>
      `;
    }

    const person = this.identity;

    if (person == null) {
      return html`<h1 class="ending landed">Merry Christmas</h1>`;
    }

    // keyed on the draw number so the landing animation replays every draw,
    // even when there's no flicker in between (reduced motion)
    return keyed(
      this.history.length,
      html`
        <h1 class="landed">${person.name}</h1>
        <h2 class="landed">${this.subtitle(person)}</h2>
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

  /** Skips a running reveal, otherwise draws the next person. */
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

    this._reveal();
  }

  _reveal() {
    // names still in play, plus whoever was just drawn (who may be on 0 now)
    const names = this.list
      .filter((p) => Number(p.count) > 0 || p.uid === this.active)
      .map((p) => p.name);

    if (reducedMotion.matches || names.length < 2) {
      this._land();
      return;
    }

    let frame = 0;

    const tick = () => {
      if (frame === FLICKER_DELAYS.length) {
        this._land();
        return;
      }

      // never show the same name twice in a row, or the flicker looks stuck
      const options = names.filter((n) => n !== this.flickerName);
      this.flickerName = options[Math.floor(Math.random() * options.length)];

      this.flickerTimer = setTimeout(tick, FLICKER_DELAYS[frame++]);
    };

    tick();
  }

  _land() {
    clearTimeout(this.flickerTimer);
    this.flickerTimer = undefined;
    this.flickerName = null;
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

      h1.flicker {
        opacity: 0.7;
        filter: blur(1px);
      }

      h2 {
        text-align: center;
        font-size: 1.5rem;
        line-height: 2rem;
        font-weight: 600;
      }

      .landed {
        animation: fade-in 300ms ease-out;
      }

      h1.landed {
        animation-name: land;
      }

      @keyframes land {
        from {
          opacity: 0.7;
          transform: scale(0.85);
        }
        60% {
          transform: scale(1.05);
        }
        to {
          opacity: 1;
          transform: scale(1);
        }
      }

      @keyframes fade-in {
        from {
          opacity: 0;
        }
      }

      @media (prefers-reduced-motion: reduce) {
        h1.landed {
          animation-name: fade-in;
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
