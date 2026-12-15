import { LitElement, html, css } from "lit";
import { base } from "../styles/base.js";
import { TheEntries } from "../views/entries/index.js";
import { ThePresenting } from "../views/presenting/index.js";
import "../components/snow-effect.js";
import "../components/the-menu.js";

export class TheApp extends LitElement {
  static properties = {
    presenting: { type: Boolean, reflect: true },
    current: { state: true },
  };

  constructor() {
    super();
    /** @type {boolean} */
    this.presenting = false;
    /** @type {string | undefined} name of the person just drawn, while presenting */
    this.current = undefined;
  }

  controlsTemplate() {
    return html`
      <div class="controls" @click=${this.blurAfterClick}>
        <the-menu
          ?presenting=${this.presenting}
          .current=${this.presenting ? this.current : undefined}
          @back=${this.toggle}
          @skip=${this.skip}
          @change=${this.reloadEntries}
        ></the-menu>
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
      <the-presenting
        @end=${this.toggle}
        @draw=${(/** @type {CustomEvent<string | undefined>} */ e) => (this.current = e.detail)}
      ></the-presenting>
    `;
  }

  /** the menu changed the people, so the list re-reads them */
  reloadEntries() {
    const entries = this.renderRoot.querySelector("the-entries");
    if (entries instanceof TheEntries) entries.reload();
  }

  skip() {
    const presenting = this.renderRoot.querySelector("the-presenting");
    if (presenting instanceof ThePresenting) presenting.skip();
  }

  toggle() {
    this.presenting = !this.presenting;
  }

  /**
   * Drops focus from a control clicked with the mouse, so Space and Enter go
   * back to drawing instead of re-pressing the button. Keyboard presses
   * (detail 0) keep focus where the user put it.
   * @param {MouseEvent} e
   */
  blurAfterClick(e) {
    // the buttons are inside the menu's shadow root, so look past retargeting
    const target = e.composedPath()[0];
    const button = target instanceof Element ? target.closest("button") : null;
    if (e.detail > 0 && button) button.blur();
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
      }
    `,
  ];
}

customElements.define("the-app", TheApp);
