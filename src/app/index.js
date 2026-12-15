import { LitElement, html, css, nothing } from "lit";
import { base } from "../styles/base.js";
import "../views/entries/index.js";
import "../views/presenting/index.js";
import "../components/snow-effect.js";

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
      <div class="controls">
        ${!this.presenting
          ? nothing
          : html`<button @click=${this.toggle}>
              <svg
                class="icon"
                xmlns="http://www.w3.org/2000/svg"
                height="24"
                viewBox="0 0 24 24"
                width="24"
              >
                <path
                  d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"
                />
              </svg>
            </button>`}
        <button @click=${this.toggleFullscreen}>
          <svg
            xmlns="http://www.w3.org/2000/svg"
            height="24"
            viewBox="0 0 24 24"
            width="24"
            class="icon"
          >
            <path d="M0 0h24v24H0z" fill="none"></path>
            <path
              d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z"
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

  toggle() {
    this.presenting = !this.presenting;
  }

  toggleFullscreen() {
    this.fullscreen = !this.fullscreen;

    if (this.fullscreen) {
      el.requestFullscreen();
      el.addEventListener("fullscreenchange", this.handleFullscreenChange);
      return;
    }

    document.exitFullscreen();
  }

  handleFullscreenChange() {
    this.fullscreen = document.fullscreenElement != null;

    if (!this.fullscreen) {
      el.removeEventListener("fullscreenchange", this.handleFullscreenChange);
    }
  }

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
