import { LitElement, html, css, nothing } from "lit";
import { base } from "../styles/base.js";
import { TheEntries } from "../views/entries/index.js";
import "../views/presenting/index.js";
import "../components/snow-effect.js";
import "../components/the-menu.js";

const el = document.documentElement;

export class TheApp extends LitElement {
  static properties = {
    presenting: { type: Boolean, reflect: true },
    fullscreen: { state: true },
  };

  constructor() {
    super();
    /** @type {boolean} */
    this.presenting = false;
    /** @type {boolean} */
    this.fullscreen = false;
  }

  controlsTemplate() {
    return html`
      <div class="controls" @click=${this.blurAfterClick}>
        ${
          !this.presenting
            ? nothing
            : html`<button @click=${this.toggle} aria-label="Back to the list">
                <svg aria-hidden="true" viewBox="0 0 24 24">
                  <path
                    d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"
                  />
                </svg>
              </button>`
        }
        ${this.presenting ? nothing : html`<the-menu @change=${this.reloadEntries}></the-menu>`}
        <button
          @click=${this.toggleFullscreen}
          aria-label=${this.fullscreen ? "Exit full screen" : "Enter full screen"}
        >
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <path
              d=${
                this.fullscreen
                  ? "M5 16h3v3h2v-5H5v2zm3-8H5v2h5V5H8v3zm6 11h2v-3h3v-2h-5v5zm2-11V5h-2v5h5V8h-3z"
                  : "M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z"
              }
            ></path>
          </svg>
        </button>
      </div>
    `;
  }

  render() {
    if (!this.presenting)
      return html`
        ${this.controlsTemplate()}
        <the-entries @start=${this.toggle}></the-entries>
      `;

    return html`
      <snow-effect></snow-effect>
      ${this.controlsTemplate()}
      <the-presenting @end=${this.toggle}></the-presenting>
    `;
  }

  /** the menu changed the people, so the list re-reads them */
  reloadEntries() {
    const entries = this.renderRoot.querySelector("the-entries");
    if (entries instanceof TheEntries) entries.reload();
  }

  toggle() {
    this.presenting = !this.presenting;
  }

  connectedCallback() {
    super.connectedCallback();
    document.addEventListener("fullscreenchange", this.syncFullscreen);
  }

  disconnectedCallback() {
    document.removeEventListener("fullscreenchange", this.syncFullscreen);
    super.disconnectedCallback();
  }

  /**
   * Drops focus from a control clicked with the mouse, so Space and Enter go
   * back to drawing instead of re-pressing the button. Keyboard presses
   * (detail 0) keep focus where the user put it.
   * @param {MouseEvent} e
   */
  blurAfterClick(e) {
    const button = /** @type {Element} */ (e.target).closest("button");
    if (e.detail > 0 && button) button.blur();
  }

  toggleFullscreen() {
    if (document.fullscreenElement) {
      document.exitFullscreen();
    } else {
      // not every browser allows it (iPhone Safari), so a refusal is fine
      el.requestFullscreen?.().catch(() => {});
    }
  }

  // Follows the browser rather than the button, so leaving with Esc or the
  // browser's own controls keeps the icon right.
  syncFullscreen = () => {
    this.fullscreen = document.fullscreenElement != null;
  };

  static styles = [
    base,
    css`
      :host {
        display: grid;
        place-content: center;
        gap: 2.5rem;
        position: relative;
        height: 100vh;
        padding: 1rem;
        background-position: center;
        background-size: cover;
        background-repeat: no-repeat;
      }

      :host(:not([presenting])) {
        background-image: url("assets/img/christmas/gifts-light.jpg");
      }

      :host([presenting]) {
        color: white;
        background-color: var(--red-800);
        background-image: url("assets/img/christmas/red-bg.jpg");
      }

      .controls {
        position: absolute;
        top: 0.5rem;
        right: 0.5rem;
        z-index: 10;
        display: inline-flex;
        border-radius: 1.5rem;
        font-size: 1.25rem;
        color: white;
        background: rgb(0 0 0 / 0.5);
        opacity: 0.75;
      }

      .controls:hover,
      .controls:focus-within {
        background: black;
        opacity: 1;
      }

      .controls button {
        display: flex;
        padding: 0.25rem;
        border-radius: 1.5rem;
        outline: none;
      }

      .controls button:focus-visible {
        box-shadow: 0 0 0 2px currentColor;
      }
    `,
  ];
}

customElements.define("the-app", TheApp);
