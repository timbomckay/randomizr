import { LitElement, html, css } from "lit";
import { base } from "../styles/base.js";
import { TheEntries } from "../views/entries/index.js";
import { ThePresenting } from "../views/presenting/index.js";
import "../components/snow-effect.js";
import "../components/the-menu.js";
import { RemoteHost } from "../remote/host.js";
import {
  getStorage,
  updateStorage,
  getSettings,
  isKid,
  byBirth,
  ChangeEvent,
} from "../utils/index.js";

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
    /** the phone remote's room, opened on load once it's been set up */
    this.remote = new RemoteHost();
    this.remote.addEventListener("command", this.command);
    const { remoteCode } = getSettings();
    if (remoteCode) this.remote.start(remoteCode);
    this.sending = false;
  }

  connectedCallback() {
    super.connectedCallback();
    window.addEventListener(ChangeEvent, this.sendState);
  }

  disconnectedCallback() {
    window.removeEventListener(ChangeEvent, this.sendState);
    super.disconnectedCallback();
  }

  updated() {
    this.sendState();
  }

  get presentingView() {
    const view = this.renderRoot.querySelector("the-presenting");
    return view instanceof ThePresenting ? view : undefined;
  }

  /** Sends the phones the current state, once per burst of changes. */
  sendState = () => {
    if (this.sending) return;
    this.sending = true;
    queueMicrotask(() => {
      this.sending = false;
      const people = getStorage();
      const { kidsAge } = getSettings();
      const view = this.presentingView;
      this.remote.send({
        type: "state",
        presenting: this.presenting,
        current: this.presenting ? this.current : undefined,
        drawn: view?.history.length ?? 0,
        total: view?.total ?? people.reduce((sum, p) => sum + (parseInt(p.count) || 0), 0),
        people: byBirth(people).map((p) => ({
          uid: p.uid,
          name: p.name,
          count: p.count,
          kid: isKid(p, kidsAge),
        })),
      });
    });
  };

  /** A command from a phone. @param {Event} e */
  command = (e) => {
    const command = /** @type {CustomEvent<import("../remote/peer.js").Command>} */ (e).detail;
    const view = this.presentingView;
    switch (command.type) {
      case "draw":
        view?._advance();
        break;
      case "skip":
        view?.skip();
        break;
      case "present":
        if (!this.presenting) this.toggle();
        break;
      case "back":
        if (this.presenting) this.toggle();
        break;
      case "count": {
        const count = String(Math.min(99, Math.max(0, parseInt(command.count) || 0)));
        updateStorage(getStorage().map((p) => (p.uid === command.uid ? { ...p, count } : p)));
        this.reloadEntries();
        break;
      }
    }
  };

  controlsTemplate() {
    return html`
      <div class="controls" @click=${this.blurAfterClick}>
        <the-menu
          ?presenting=${this.presenting}
          .current=${this.presenting ? this.current : undefined}
          .remote=${this.remote}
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

  /** the people changed: the list re-reads them, or the draw re-deals */
  reloadEntries() {
    const view = this.renderRoot.querySelector("the-entries, the-presenting");
    if (view instanceof TheEntries) view.reload();
    if (view instanceof ThePresenting) view.recount();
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

      /* the list: the inside of a card, deep pine, lit from the middle */
      :host(:not([presenting])) {
        background: radial-gradient(ellipse at 50% 40%, #1b5440 0%, #0f3d2e 55%, #0a2c21 100%);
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
