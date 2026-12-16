import { LitElement, html, css, nothing } from "lit";
import { base } from "../styles/base.js";
import { loadPeer, PREFIX, cleanCode } from "./peer.js";
import { HEARTBEAT } from "./host.js";

/** @typedef {import("./peer.js").State} State */
/** @typedef {import("./peer.js").Command} Command */

/** The last room this phone joined, so reopening the page goes straight back. */
const RoomName = "randomizr:remote-room";

/**
 * The phone remote: joins the display's room by code, then draws, skips,
 * starts and stops presenting, and fixes gift counts mid-game. See ADR 0003.
 */
export class TheRemote extends LitElement {
  static properties = {
    code: { state: true },
    status: { state: true },
    state: { state: true },
  };

  constructor() {
    super();
    /** the room code, from the link or typed in */
    this.code = cleanCode(
      new URLSearchParams(location.search).get("room") ?? localStorage.getItem(RoomName) ?? "",
    );
    /** @type {"idle" | "connecting" | "connected" | "missing" | "offline"} */
    this.status = "idle";
    /** @type {State | undefined} the display's latest state */
    this.state = undefined;
    /** @type {import("peerjs").Peer | undefined} */
    this.peer = undefined;
    /** @type {import("peerjs").DataConnection | undefined} */
    this.conn = undefined;
    /** @type {ReturnType<typeof setTimeout> | undefined} */
    this.retryTimer = undefined;
    /** when the display was last heard from */
    this.heard = 0;
    /** failed attempts in a row; a problem is only shown after a few */
    this.failures = 0;
    // the display resends its state as a heartbeat; silence means it's gone
    setInterval(() => {
      if (this.status === "connected" && Date.now() - this.heard > HEARTBEAT * 3) this.restart();
    }, HEARTBEAT);
  }

  connectedCallback() {
    super.connectedCallback();
    if (this.code.length === 4) this.join(this.code);
    // A phone that slept or lost signal has usually lost the connection too,
    // often without saying so: start over as soon as it's back.
    document.addEventListener("visibilitychange", this.wake);
    window.addEventListener("pageshow", this.wake);
    window.addEventListener("online", this.wake);
  }

  disconnectedCallback() {
    document.removeEventListener("visibilitychange", this.wake);
    window.removeEventListener("pageshow", this.wake);
    window.removeEventListener("online", this.wake);
    this.peer?.destroy();
    super.disconnectedCallback();
  }

  wake = () => {
    if (document.visibilityState !== "visible" || !this.code) return;
    const fresh = this.status === "connected" && Date.now() - this.heard < HEARTBEAT * 2;
    if (!fresh) this.restart();
  };

  /** Drops whatever is left of the old connection and joins again now. */
  restart() {
    if (!this.code) return;
    this.failures = 0;
    this.conn?.close();
    this.conn = undefined;
    this.peer?.destroy();
    this.peer = undefined;
    this.join(this.code);
  }

  /** @param {string} code */
  async join(code) {
    clearTimeout(this.retryTimer);
    this.code = code;
    localStorage.setItem(RoomName, code);
    history.replaceState(null, "", `?room=${code}`);
    if (this.status !== "connected") this.status = "connecting";

    let Peer;
    try {
      Peer = await loadPeer();
    } catch {
      this.fail("offline");
      return;
    }

    if (!this.peer || this.peer.destroyed) {
      const peer = new Peer();
      this.peer = peer;
      peer.on("open", () => this.connect());
      peer.on("disconnected", () => !peer.destroyed && peer.reconnect());
      peer.on("error", (err) => {
        if (this.peer !== peer) return;
        // no display has this room open: the TV is reloading, off, or it's
        // the wrong code. Anything else is the connection service.
        if (err.type !== "peer-unavailable") {
          peer.destroy();
          this.peer = undefined;
        }
        this.fail(err.type === "peer-unavailable" ? "missing" : "offline");
      });
    } else if (this.peer.open) {
      this.connect();
    }
  }

  connect() {
    if (!this.peer) return;
    this.conn?.close();
    const conn = this.peer.connect(PREFIX + this.code, { reliable: true });
    this.conn = conn;
    conn.on("open", () => {
      if (this.conn !== conn) return;
      this.status = "connected";
      this.failures = 0;
      this.heard = Date.now();
    });
    conn.on("data", (data) => {
      if (this.conn !== conn) return;
      this.heard = Date.now();
      this.state = /** @type {State} */ (data);
    });
    conn.on("close", () => {
      if (this.conn === conn) this.fail("missing");
    });
  }

  /**
   * An attempt failed: try again soon, sooner at first. The first few
   * failures still read as connecting, since most are a blip.
   * @param {"missing" | "offline"} why
   */
  fail(why) {
    this.failures += 1;
    this.status = this.failures >= 3 ? why : "connecting";
    clearTimeout(this.retryTimer);
    const wait = Math.min(8000, 500 * 2 ** this.failures);
    this.retryTimer = setTimeout(() => this.code && this.join(this.code), wait);
  }

  /** @param {Command} command */
  send(command) {
    if (this.conn?.open) this.conn.send(command);
  }

  /**
   * Changes a count here straight away, then tells the display.
   * @param {string} uid
   * @param {number} by
   */
  nudge(uid, by) {
    if (!this.state) return;
    const person = this.state.people.find((p) => p.uid === uid);
    if (!person) return;
    const count = String(Math.min(99, Math.max(0, (parseInt(person.count) || 0) + by)));
    this.state = {
      ...this.state,
      people: this.state.people.map((p) => (p.uid === uid ? { ...p, count } : p)),
    };
    this.send({ type: "count", uid, count });
  }

  leave() {
    clearTimeout(this.retryTimer);
    this.peer?.destroy();
    this.peer = undefined;
    this.conn = undefined;
    this.state = undefined;
    this.status = "idle";
    this.code = "";
    localStorage.removeItem(RoomName);
    history.replaceState(null, "", location.pathname);
  }

  render() {
    if (this.status === "idle") return this.joinTemplate();

    return html`
      <header>
        <span class="dot ${this.status}"></span>
        <span class="status">
          ${this.status === "connecting" && this.state ? "Reconnecting to" : STATUS[this.status]}
          <strong>${this.code}</strong>
        </span>
        ${this.status === "missing" || this.status === "offline"
          ? html`<button class="link" @click=${this.restart}>Retry</button>`
          : nothing}
        <button class="link" @click=${this.leave}>Change</button>
      </header>
      ${this.state
        ? html`<div class=${this.status === "connected" ? "" : "stale"} ?inert=${this.status !== "connected"}>
            ${this.controlsTemplate(this.state)}
          </div>`
        : nothing}
    `;
  }

  joinTemplate() {
    return html`
      <form class="join" @submit=${this.submitCode}>
        <h1>Randomizr remote</h1>
        <p>Type the code shown on the TV, under ⋮ › Phone remote.</p>
        <input
          name="code"
          autocomplete="off"
          autocapitalize="characters"
          spellcheck="false"
          maxlength="4"
          placeholder="ABCD"
          aria-label="Room code"
          .value=${this.code}
          required
        />
        <button class="big" type="submit">Connect</button>
      </form>
    `;
  }

  /** @param {SubmitEvent} e */
  submitCode(e) {
    e.preventDefault();
    const data = new FormData(/** @type {HTMLFormElement} */ (e.target));
    const code = cleanCode(String(data.get("code") ?? ""));
    if (code.length === 4) this.join(code);
  }

  /** @param {State} state */
  controlsTemplate(state) {
    return html`
      <section class="stage">
        ${state.presenting
          ? html`
              <p class="count">${state.drawn} of ${state.total} opened</p>
              <h1>${state.current ?? (state.drawn ? "Merry Christmas" : "…")}</h1>
              <button class="big" @click=${() => this.send({ type: "draw" })}>Draw next</button>
              ${state.current
                ? html`<button class="ghost" @click=${() => this.send({ type: "skip" })}>
                    Skip ${state.current}, back later
                  </button>`
                : nothing}
              <button class="link" @click=${() => this.send({ type: "back" })}>
                Back to the list
              </button>
            `
          : html`
              <p class="count">${state.total} gifts to open</p>
              <button class="big" @click=${() => this.send({ type: "present" })}>Start</button>
            `}
      </section>

      <section class="people">
        <h2>Gift counts</h2>
        <ul>
          ${state.people.map(
            (p) => html`<li>
              <span class="name"
                >${p.name} ${p.kid ? html`<span class="kid">kid</span>` : nothing}</span
              >
              <button
                class="step"
                aria-label="One fewer for ${p.name}"
                ?disabled=${(parseInt(p.count) || 0) <= 0}
                @click=${() => this.nudge(p.uid, -1)}
              >
                −
              </button>
              <span class="n" aria-label="${p.count} gifts">${p.count}</span>
              <button
                class="step"
                aria-label="One more for ${p.name}"
                @click=${() => this.nudge(p.uid, 1)}
              >
                +
              </button>
            </li>`,
          )}
        </ul>
      </section>
    `;
  }

  static styles = [
    base,
    css`
      :host {
        display: block;
        min-height: 100dvh;
        padding: 1rem 1rem calc(1rem + env(safe-area-inset-bottom));
        color: var(--slate-900);
        background: linear-gradient(160deg, oklch(40% 0.14 25), oklch(30% 0.1 20));
        font-size: 16px;
      }

      header {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        max-width: 28rem;
        margin: 0 auto 1rem;
        font-size: 0.875rem;
        color: white;
      }

      header .status {
        margin-right: auto;
      }

      header .link {
        color: white;
      }

      .stale {
        opacity: 0.5;
        transition: opacity 200ms;
      }

      .dot {
        width: 0.625rem;
        height: 0.625rem;
        border-radius: 50%;
        background: var(--slate-300);
      }

      .dot.connected {
        background: oklch(80% 0.18 150);
      }

      .dot.missing,
      .dot.offline {
        background: oklch(80% 0.15 80);
      }

      section,
      .join {
        display: grid;
        gap: 0.75rem;
        max-width: 28rem;
        margin: 0 auto 1rem;
        padding: 1.25rem;
        border-radius: 1rem;
        background: white;
        box-shadow: 0 1rem 2rem rgb(0 0 0 / 0.25);
      }

      .join {
        margin-top: 15vh;
        text-align: center;
      }

      .join h1 {
        font-size: 1.5rem;
        font-weight: 800;
      }

      .join p {
        color: var(--slate-500);
      }

      .join input {
        padding: 0.5rem;
        border-bottom: 2px solid var(--slate-300);
        font-size: 2.5rem;
        font-weight: 800;
        letter-spacing: 0.3em;
        text-align: center;
        text-transform: uppercase;
        outline: none;
      }

      .join input:focus {
        border-color: var(--red-600);
      }

      .stage {
        text-align: center;
      }

      .stage h1 {
        font-family: "The Perfect Christmas";
        font-weight: normal;
        font-size: 3.5rem;
        line-height: 1;
        color: var(--red-600);
        overflow-wrap: anywhere;
      }

      .count {
        font-size: 0.875rem;
        font-weight: 600;
        color: var(--slate-500);
      }

      .big {
        padding: 1rem;
        border-radius: 0.75rem;
        font-size: 1.25rem;
        font-weight: 800;
        color: white;
        background: var(--red-600);
        touch-action: manipulation;
      }

      .big:active {
        background: var(--red-800);
      }

      .ghost {
        padding: 0.75rem;
        border: 2px solid var(--slate-200);
        border-radius: 0.75rem;
        font-weight: 700;
      }

      .link {
        font-size: 0.875rem;
        font-weight: 600;
        text-decoration: underline;
        color: var(--slate-500);
      }

      h2 {
        font-size: 0.875rem;
        font-weight: 800;
        letter-spacing: 0.05em;
        text-transform: uppercase;
        color: var(--slate-500);
      }

      li {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        padding: 0.375rem 0;
        border-bottom: 1px solid var(--slate-100);
        font-weight: 700;
      }

      .name {
        flex: 1;
        min-width: 0;
      }

      .kid {
        margin-left: 0.25rem;
        padding: 0 0.375rem;
        border-radius: 9999px;
        font-size: 0.75rem;
        color: white;
        background: var(--green-700);
      }

      .step {
        width: 2.5rem;
        height: 2.5rem;
        border-radius: 50%;
        font-size: 1.25rem;
        font-weight: 700;
        background: var(--slate-100);
        touch-action: manipulation;
      }

      .step:disabled {
        opacity: 0.35;
      }

      .n {
        width: 1.5rem;
        text-align: center;
        font-variant-numeric: tabular-nums;
      }
    `,
  ];
}

/** @type {Record<TheRemote["status"], string>} */
const STATUS = {
  idle: "",
  connecting: "Connecting to",
  connected: "Connected to",
  missing: "Waiting for the TV with code",
  offline: "No connection yet. Still trying",
};

customElements.define("the-remote", TheRemote);
