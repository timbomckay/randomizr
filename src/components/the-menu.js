import { LitElement, html, svg, css, nothing } from "lit";
import { generate } from "lean-qr";
import { newRoomCode } from "../remote/peer.js";
import { base } from "../styles/base.js";
import {
  getStorage,
  updateStorage,
  getSettings,
  updateSettings,
  isKid,
  byBirth,
  getHistory,
  clearHistory,
} from "../utils/index.js";

/** @typedef {import("../utils/storage.js").Person} Person */

const ICONS = {
  more: "M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z",
  gifts:
    "M20 6h-2.18c.11-.31.18-.65.18-1 0-1.66-1.34-3-3-3-1.05 0-1.96.54-2.5 1.35l-.5.67-.5-.68C10.96 2.54 10.05 2 9 2 7.34 2 6 3.34 6 5c0 .35.07.69.18 1H4c-1.11 0-1.99.89-1.99 2L2 19c0 1.11.89 2 2 2h16c1.11 0 2-.89 2-2V8c0-1.11-.89-2-2-2zm-5-2c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1zM9 4c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1zm11 15H4v-2h16v2zm0-5H4V8h5.08L7 10.83 8.62 12 11 8.76l1-1.36 1 1.36L15.38 12 17 10.83 14.92 8H20v6z",
  people:
    "M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z",
  enterFullscreen: "M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z",
  exitFullscreen: "M5 16h3v3h2v-5H5v2zm3-8H5v2h5V5H8v3zm6 11h2v-3h3v-2h-5v5zm2-11V5h-2v5h5V8h-3z",
  kids: "M9 11.75c-.69 0-1.25.56-1.25 1.25s.56 1.25 1.25 1.25 1.25-.56 1.25-1.25-.56-1.25-1.25-1.25zm6 0c-.69 0-1.25.56-1.25 1.25s.56 1.25 1.25 1.25 1.25-.56 1.25-1.25-.56-1.25-1.25-1.25zM12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8 0-.29.02-.58.05-.86 2.36-1.05 4.23-2.98 5.21-5.37C11.07 8.33 14.05 10 17.42 10c.78 0 1.53-.09 2.25-.26.21.71.33 1.47.33 2.26 0 4.41-3.59 8-8 8z",
  history:
    "M13 3a9 9 0 0 0-9 9H1l3.89 3.89.07.14L9 12H6c0-3.87 3.13-7 7-7s7 3.13 7 7-3.13 7-7 7c-1.93 0-3.68-.79-4.94-2.06l-1.42 1.42A8.954 8.954 0 0 0 13 21a9 9 0 0 0 0-18zm-1 5v5l4.28 2.54.72-1.21-3.5-2.08V8H12z",
  skip: "M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z",
  phone:
    "M17 1.01 7 1c-1.1 0-2 .9-2 2v18c0 1.1.9 2 2 2h10c1.1 0 2-.9 2-2V3c0-1.1-.9-1.99-2-1.99zM17 19H7V5h10v14z",
  back: "M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z",
  close:
    "M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z",
};

const TITLES = {
  gifts: "Reset gifts",
  people: "People",
  kids: "Kids first",
  history: `Draw history ${new Date().getFullYear()}`,
  remote: "Phone remote",
};

/** @type {Record<import("../remote/host.js").Status, string>} */
const REMOTE_STATUS = {
  off: "Off",
  connecting: "Connecting…",
  ready: "Ready",
  offline: "Can't reach the connection service. Retrying; the draw works without it.",
};

/**
 * A QR code as an SVG, one square per dark module.
 * @param {string} text
 */
function qrCode(text) {
  const code = generate(text);
  let d = "";
  for (let y = 0; y < code.size; y++) {
    for (let x = 0; x < code.size; x++) if (code.get(x, y)) d += `M${x} ${y}h1v1h-1z`;
  }
  const pad = 2;
  return svg`<svg class="qr" viewBox="${-pad} ${-pad} ${code.size + 2 * pad} ${code.size + 2 * pad}"
    role="img" aria-label="QR code for the remote link" shape-rendering="crispEdges">
    <rect x=${-pad} y=${-pad} width=${code.size + 2 * pad} height=${code.size + 2 * pad} fill="white" />
    <path d=${d} />
  </svg>`;
}

/** @param {string} d */
const icon = (d) => html`<svg aria-hidden="true" viewBox="0 0 24 24"><path d=${d} /></svg>`;

/**
 * The ⋮ button in the top-right corner, its dropdown, and the dialogs the
 * dropdown opens. While presenting it leaves out resetting gifts and the
 * kids' age; people and their counts can change, and the draw re-deals.
 *
 * Fires `change` after it changes the people, so the list or the draw can
 * reload, `skip` to skip the person just drawn, and `back` for "Back to the
 * list".
 */
export class TheMenu extends LitElement {
  static properties = {
    presenting: { type: Boolean },
    current: { attribute: false },
    remote: { attribute: false },
    fullscreen: { state: true },
    expanded: { state: true },
    view: { state: true },
    count: { state: true },
    added: { state: true },
    people: { state: true },
    history: { state: true },
    kidsAge: { state: true },
  };

  constructor() {
    super();
    /** whether the app is presenting, which trims the menu */
    this.presenting = false;
    /** @type {string | undefined} who was just drawn, while presenting */
    this.current = undefined;
    /** @type {import("../remote/host.js").RemoteHost | undefined} */
    this.remote = undefined;
    /** @type {import("../utils/storage.js").Draw[]} this year's draws, re-read when shown */
    this.history = [];
    this.fullscreen = document.fullscreenElement != null;
    /** whether the dropdown is open */
    this.expanded = false;
    /** @type {"gifts" | "people" | "kids" | "history" | "remote"} which dialog is showing */
    this.view = "gifts";
    /** the default count: given to everyone at once, and to new people */
    this.count = getSettings().defaultCount;
    /** name of the person just added, shown as a confirmation */
    this.added = "";
    /** @type {Person[]} everyone, re-read whenever the people dialog opens */
    this.people = [];
    /** people this age or under are kids and draw first; 0 means no split */
    this.kidsAge = getSettings().kidsAge;
    /** set when a press outside the open dropdown is only closing it */
    this.dismissing = false;
  }

  get dialog() {
    return /** @type {HTMLDialogElement} */ (this.renderRoot.querySelector("dialog"));
  }

  get dropdown() {
    return /** @type {HTMLElement} */ (this.renderRoot.querySelector("[popover]"));
  }

  /** asks the dropdown itself: its toggle event only arrives a moment later */
  get isOpen() {
    return this.dropdown?.matches(":popover-open") ?? false;
  }

  connectedCallback() {
    super.connectedCallback();
    document.addEventListener("fullscreenchange", this.syncFullscreen);
    // capture, so these run before presenting's own listeners on the window
    window.addEventListener("pointerdown", this.notePress, true);
    window.addEventListener("click", this.swallowDismiss, true);
    window.addEventListener("keydown", this.swallowEscape, true);
  }

  disconnectedCallback() {
    document.removeEventListener("fullscreenchange", this.syncFullscreen);
    window.removeEventListener("pointerdown", this.notePress, true);
    window.removeEventListener("click", this.swallowDismiss, true);
    window.removeEventListener("keydown", this.swallowEscape, true);
    super.disconnectedCallback();
  }

  render() {
    return html`
      <button
        class="open"
        aria-label="Menu"
        aria-haspopup="menu"
        aria-expanded=${this.expanded}
        @click=${this.toggleDropdown}
      >
        ${icon(ICONS.more)}
      </button>

      <div popover @toggle=${this.syncExpanded}>
        ${
          this.presenting
            ? nothing
            : html`
                <button class="item" @click=${() => this.show("gifts")}>
                  ${icon(ICONS.gifts)} Reset gifts
                </button>`
        }
        <button class="item" @click=${() => this.show("people")}>
          ${icon(ICONS.people)} People
        </button>
        ${
          this.presenting
            ? nothing
            : html`
                <button class="item" @click=${() => this.show("kids")}>
                  ${icon(ICONS.kids)} Kids first
                  <span class="hint">${this.kidsAge > 0 ? `${this.kidsAge} and under` : "Off"}</span>
                </button>
              `
        }
        ${
          this.presenting && this.current
            ? html`<button class="item" @click=${this.skip}>
                ${icon(ICONS.skip)} Skip ${this.current}
                <span class="hint">back later</span>
              </button>`
            : nothing
        }
        <button class="item" @click=${() => this.show("history")}>
          ${icon(ICONS.history)} Draw history
        </button>
        <button class="item" @click=${() => this.show("remote")}>
          ${icon(ICONS.phone)} Phone remote
        </button>
        <hr />
        <button class="item" @click=${this.toggleFullscreen}>
          ${
            this.fullscreen
              ? html`${icon(ICONS.exitFullscreen)} Exit full screen`
              : html`${icon(ICONS.enterFullscreen)} Full screen`
          }
        </button>
        ${
          this.presenting
            ? html`<button class="item" @click=${this.back}>
                ${icon(ICONS.back)} Back to the list
              </button>`
            : nothing
        }
      </div>

      <dialog aria-labelledby="menu-title" @click=${this.closeOnBackdrop}>
        <header>
          <h2 id="menu-title">${TITLES[this.view]}</h2>
          <button class="close" @click=${this.close} aria-label="Close">
            ${icon(ICONS.close)}
          </button>
        </header>
        ${
          this.view === "gifts"
            ? this.giftsTemplate()
            : this.view === "kids"
              ? this.kidsTemplate()
              : this.view === "history"
                ? this.historyTemplate()
                : this.view === "remote"
                  ? this.remoteTemplate()
                  : this.peopleTemplate()
        }
      </dialog>
    `;
  }

  giftsTemplate() {
    return html`
      <p>Give everyone the same number of gifts, for a new year or after a test run.</p>
      <form @submit=${this.giveEveryone}>
        <label>
          <input
            class="count"
            type="number"
            name="count"
            min="0"
            max="99"
            aria-label="Gifts for everyone"
            .value=${this.count}
          />
          gifts each
        </label>
        <button class="button" type="submit">Apply</button>
      </form>
    `;
  }

  remoteTemplate() {
    const code = getSettings().remoteCode;
    if (!code || !this.remote) return nothing;
    const url = new URL(`remote.html?room=${code}`, location.href).href;
    const phones = this.remote.phones.size;
    return html`
      <div class="pairing">
        ${qrCode(url)}
        <div>
          <p>Scan with a phone's camera, or open the link and type the code.</p>
          <p class="code" aria-label="Room code ${code.split("").join(" ")}">${code}</p>
          <p class="link">${url.replace(/^https?:\/\//, "").replace(/\?.*$/, "")}</p>
          <p class="status">
            ${REMOTE_STATUS[this.remote.status]}
            ${this.remote.status === "ready"
              ? phones
                ? ` · ${phones} ${phones === 1 ? "phone" : "phones"} connected`
                : " · no phones yet"
              : ""}
          </p>
        </div>
      </div>
      <div class="actions">
        <button type="button" class="text-button" @click=${this.newCode}>New code</button>
      </div>
    `;
  }

  /** A new room code: phones paired with the old one have to scan again. */
  newCode() {
    const remoteCode = newRoomCode();
    updateSettings({ remoteCode });
    this.remote?.start(remoteCode);
    this.requestUpdate();
  }

  /** @param {Map<string, unknown>} changed */
  willUpdate(changed) {
    if (changed.has("remote")) {
      const old = /** @type {EventTarget | undefined} */ (changed.get("remote"));
      old?.removeEventListener("status", this.remoteChanged);
      this.remote?.addEventListener("status", this.remoteChanged);
    }
  }

  remoteChanged = () => this.requestUpdate();

  historyTemplate() {
    const names = new Map(getStorage().map((p) => [p.uid, p.name]));
    const opened = this.history.filter((d) => !d.skipped).length;
    let n = 0;
    return html`
      <p>
        ${opened === 0
          ? "Nothing drawn yet this year."
          : `${opened} ${opened === 1 ? "gift" : "gifts"} opened so far. Skips are crossed out.`}
      </p>
      ${this.history.length
        ? html`<ol class="log">
              ${this.history.map(
                (draw) => html`<li class=${draw.skipped ? "skipped" : ""}>
                  <span class="n">${draw.skipped ? "" : ++n}</span>
                  <span class="who">${names.get(draw.uid) ?? "Removed person"}</span>
                  <time datetime=${draw.at}
                    >${new Date(draw.at).toLocaleString(undefined, {
                      weekday: "short",
                      hour: "numeric",
                      minute: "2-digit",
                    })}</time
                  >
                </li>`,
              )}
            </ol>
            <div class="actions">
              <button type="button" class="text-button" @click=${this.clearHistory}>
                Clear this year
              </button>
            </div>`
        : nothing}
    `;
  }

  kidsTemplate() {
    return html`
      <p>Kids open all their gifts before the adults. Set the age to 0 to draw everyone together.</p>
      <form @submit=${this.setKidsAge}>
        <label>
          Kids are
          <input
            class="count"
            type="number"
            name="age"
            min="0"
            max="99"
            aria-label="Kids' age"
            .value=${String(this.kidsAge)}
          />
          and under
        </label>
        <button class="button" type="submit">Apply</button>
      </form>
    `;
  }

  peopleTemplate() {
    return html`
      <p>
        A birthday is optional.
        ${
          this.kidsAge > 0
            ? `Anyone ${this.kidsAge} or under on the day is a kid and draws first; no birthday counts as an adult.`
            : "Kids first is off, so everyone draws together."
        }
      </p>
      <ul>
        ${this.people.map(
          (person) =>
            html`<li>
              <input
                type="number"
                class="count"
                min="0"
                max="99"
                aria-label="Gift count for ${person.name}"
                .value=${person.count}
                @change=${(/** @type {Event} */ e) =>
                  this.setCount(person, /** @type {HTMLInputElement} */ (e.target).value)}
              />
              <span class="who">
                ${person.name} ${isKid(person, this.kidsAge) ? html`<span class="kid">kid</span>` : nothing}
              </span>
              <input
                type="date"
                class="birthday"
                aria-label="Birthday for ${person.name}"
                .value=${person.birthday ?? ""}
                @change=${(/** @type {Event} */ e) =>
                  this.setBirthday(person, /** @type {HTMLInputElement} */ (e.target).value)}
              />
              <button
                type="button"
                class="remove"
                aria-label="Remove ${person.name}"
                @click=${() => this.removePerson(person)}
              >
                ${icon(ICONS.close)}
              </button>
            </li>`,
        )}
      </ul>
      <form @submit=${this.addPerson}>
        <input
          class="count"
          type="number"
          name="count"
          min="1"
          max="99"
          aria-label="Gift count"
          .value=${this.count}
        />
        <input class="name" type="text" name="name" placeholder="Name" aria-label="Name" required />
        <input class="birthday" type="date" name="birthday" aria-label="Birthday (optional)" />
        <button class="button" type="submit">Add</button>
      </form>
      <p class="added" aria-live="polite">${this.added ? `Added ${this.added}` : ""}</p>
    `;
  }

  toggleDropdown() {
    this.dropdown.togglePopover();
  }

  /** @param {ToggleEvent} e */
  syncExpanded(e) {
    this.expanded = e.newState === "open";
  }

  /** @param {"gifts" | "people" | "kids" | "history" | "remote"} view */
  async show(view) {
    this.dropdown.hidePopover();
    this.view = view;
    this.added = "";
    this.people = byBirth(getStorage());
    this.history = getHistory();
    // the first time the remote is opened, it gets its room
    if (view === "remote" && !getSettings().remoteCode) this.newCode();
    await this.updateComplete;
    this.dialog.showModal();
    // the latest draws are at the bottom
    const log = this.renderRoot.querySelector(".log");
    if (log) log.scrollTop = log.scrollHeight;
  }

  close() {
    this.dialog.close();
  }

  /**
   * A click on the dialog element itself, not its contents, is on the
   * backdrop around it.
   * @param {MouseEvent} e
   */
  closeOnBackdrop(e) {
    if (e.target === this.dialog) this.close();
  }

  skip() {
    this.dropdown.hidePopover();
    this.dispatchEvent(new CustomEvent("skip"));
  }

  clearHistory() {
    if (!confirm("Clear this year's draw history? This can't be undone.")) return;
    clearHistory();
    this.history = [];
  }

  back() {
    this.dropdown.hidePopover();
    this.dispatchEvent(new CustomEvent("back"));
  }

  /**
   * @param {Person} person
   * @param {string} value
   */
  setCount(person, value) {
    const count = String(Math.min(99, Math.max(0, parseInt(value) || 0)));
    /** @param {Person} p */
    const set = (p) => (p.uid === person.uid ? { ...p, count } : p);
    updateStorage(getStorage().map(set));
    this.people = this.people.map(set);
    this.changed();
  }

  toggleFullscreen() {
    this.dropdown.hidePopover();
    if (document.fullscreenElement) {
      document.exitFullscreen();
    } else {
      // not every browser allows it (iPhone Safari), so a refusal is fine
      document.documentElement.requestFullscreen?.().catch(() => {});
    }
  }

  // Follows the browser rather than the menu, so leaving with Esc or the
  // browser's own controls keeps the label right.
  syncFullscreen = () => {
    this.fullscreen = document.fullscreenElement != null;
  };

  // A press outside the open dropdown only closes it: it mustn't also reach
  // the presenting screen and draw someone.
  /** @param {PointerEvent} e */
  notePress = (e) => {
    this.dismissing = this.isOpen && !e.composedPath().includes(this);
  };

  /** @param {MouseEvent} e */
  swallowDismiss = (e) => {
    if (!this.dismissing) return;
    this.dismissing = false;
    e.stopImmediatePropagation();
    e.preventDefault();
  };

  // Esc with the dropdown open closes the dropdown, not the presenting screen.
  /** @param {KeyboardEvent} e */
  swallowEscape = (e) => {
    if (e.key !== "Escape" || !this.isOpen) return;
    e.stopImmediatePropagation();
    this.dropdown.hidePopover();
  };

  changed() {
    this.dispatchEvent(new CustomEvent("change"));
  }

  /** @param {SubmitEvent} e */
  giveEveryone = (e) => {
    e.preventDefault();

    const data = new FormData(/** @type {HTMLFormElement} */ (e.target));
    const count = String(Math.max(0, parseInt(String(data.get("count"))) || 0));

    this.count = count;
    updateStorage(getStorage().map((person) => ({ ...person, count })));
    updateSettings({ defaultCount: count });

    this.changed();
    this.close();
  };

  /** @param {SubmitEvent} e */
  addPerson = (e) => {
    e.preventDefault();

    const form = /** @type {HTMLFormElement} */ (e.target);
    const data = new FormData(form);
    const name = String(data.get("name") ?? "").trim();
    if (!name) return;

    /** @type {Person} */
    const person = { uid: crypto.randomUUID(), name, count: String(data.get("count") ?? "1") };
    const birthday = String(data.get("birthday") ?? "");
    if (birthday) person.birthday = birthday;
    updateStorage([...getStorage(), person]);
    this.people = byBirth(getStorage());

    // stays open, with the name cleared, for adding the next person
    this.added = name;
    const nameInput = form.elements.namedItem("name");
    const birthdayInput = form.elements.namedItem("birthday");
    if (birthdayInput instanceof HTMLInputElement) birthdayInput.value = "";
    if (nameInput instanceof HTMLInputElement) {
      nameInput.value = "";
      nameInput.focus();
    }

    this.changed();
  };

  /**
   * @param {Person} person
   * @param {string} birthday YYYY-MM-DD, or empty to clear it
   */
  setBirthday(person, birthday) {
    /** @param {Person} p */
    const set = (p) => {
      if (p.uid !== person.uid) return p;
      const { birthday: _, ...rest } = p;
      return birthday ? { ...rest, birthday } : rest;
    };
    updateStorage(getStorage().map(set));
    // rows keep their place while the dialog is open: a date input reports
    // each digit of the year, so re-sorting would move the row mid-typing
    this.people = this.people.map(set);
    this.changed();
  }

  /** @param {SubmitEvent} e */
  setKidsAge = (e) => {
    e.preventDefault();

    const data = new FormData(/** @type {HTMLFormElement} */ (e.target));
    this.kidsAge = Math.min(99, Math.max(0, parseInt(String(data.get("age"))) || 0));
    updateSettings({ kidsAge: this.kidsAge });

    this.changed();
    this.close();
  };

  /** @param {Person} person */
  removePerson(person) {
    updateStorage(getStorage().filter((p) => p.uid !== person.uid));
    this.people = byBirth(getStorage());
    this.added = "";
    this.changed();
  }

  static styles = [
    base,
    css`
      :host {
        display: contents;
      }

      /* a little ornament: red bauble, white dots, green ring */
      .open {
        display: flex;
        padding: 0.25rem;
        border: 2px solid var(--green-700);
        border-radius: 50%;
        font-size: 1.25rem;
        color: white;
        background: radial-gradient(circle at 35% 30%, var(--red-500), var(--red-800));
        box-shadow: 0 2px 6px rgb(0 0 0 / 0.3);
        outline: none;
        transition: transform 150ms ease, box-shadow 150ms ease;
      }

      .open:hover,
      .open:focus-visible,
      .open[aria-expanded="true"] {
        transform: scale(1.08);
        box-shadow: 0 2px 8px rgb(0 0 0 / 0.35);
      }

      .open:focus-visible {
        outline: 2px solid var(--green-700);
        outline-offset: 2px;
      }

      @media (prefers-reduced-motion: reduce) {
        .open {
          transition: none;
        }
        .open:hover,
        .open:focus-visible,
        .open[aria-expanded="true"] {
          transform: none;
        }
      }

      /* the dropdown: a popover in the top layer, pinned under the button */
      [popover] {
        position: fixed;
        inset: 2.75rem 0.5rem auto auto;
        min-width: 13rem;
        margin: 0;
        padding: 0.375rem;
        border-radius: 0.5rem;
        font-size: 0.9375rem;
        color: var(--slate-900);
        background: white;
        box-shadow: 0 0.75rem 2rem rgb(0 0 0 / 0.25);
      }

      .item {
        display: flex;
        align-items: center;
        gap: 0.75rem;
        width: 100%;
        padding: 0.5rem 0.75rem;
        border-radius: 0.375rem;
        font-weight: 600;
        text-align: left;
        outline: none;
      }

      .item svg {
        font-size: 1.25rem;
        color: var(--slate-500);
      }

      .hint {
        margin-left: auto;
        padding-left: 1rem;
        font-size: 0.8125rem;
        font-weight: 500;
        color: var(--slate-500);
      }

      .item:hover,
      .item:focus-visible {
        background: var(--slate-100);
      }

      hr {
        margin: 0.375rem 0;
        border-top: 1px solid var(--slate-200);
      }

      dialog {
        width: min(30rem, calc(100vw - 2rem));
        font-size: 1rem;
        margin: auto;
        padding: 1.5rem;
        border-radius: 0.75rem;
        color: var(--slate-900);
        background: white;
        box-shadow: 0 1.5rem 3rem rgb(0 0 0 / 0.3);
      }

      dialog::backdrop {
        background: rgb(15 23 42 / 0.5);
      }

      header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 1rem;
      }

      h2 {
        font-size: 1.25rem;
        font-weight: 800;
        letter-spacing: var(--tracking-tight);
      }

      .close {
        display: grid;
        place-content: center;
        width: 2rem;
        height: 2rem;
        border-radius: 9999px;
        font-size: 1.25rem;
        color: var(--slate-500);
      }

      .close:hover,
      .close:focus-visible {
        color: var(--slate-900);
        background: var(--slate-100);
        outline: none;
      }

      p {
        margin-top: 0.25rem;
        font-size: 0.875rem;
        color: var(--slate-500);
      }

      form {
        display: flex;
        align-items: center;
        gap: 0.75rem;
        margin-top: 0.75rem;
      }

      label {
        display: flex;
        flex: 1;
        align-items: center;
        gap: 0.5rem;
        font-weight: 600;
      }

      input {
        padding: 0.25rem 0;
        border-bottom: 2px solid var(--slate-300);
        font-weight: 700;
        outline: none;
        transition: border-color 150ms;
      }

      input:focus-visible {
        border-color: var(--red-600);
      }

      .count {
        width: 3rem;
        text-align: center;
      }

      .name {
        flex: 1;
        min-width: 0;
      }

      .button {
        padding: 0.375rem 1rem;
        border-radius: var(--radius);
        font-size: 0.875rem;
        font-weight: 700;
        color: white;
        background: var(--red-600);
      }

      .button:hover {
        background: var(--red-800);
      }

      ul {
        display: grid;
        gap: 0.25rem;
        margin-top: 0.75rem;
        max-height: 16rem;
        overflow: auto;
      }

      li {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        padding: 0.25rem;
        border-radius: 0.5rem;
        font-size: 0.875rem;
        font-weight: 700;
        background: var(--slate-100);
      }

      .who {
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

      .birthday {
        width: 8.5rem;
        font-size: 0.8125rem;
        font-weight: 600;
        color: var(--slate-700);
      }

      li .birthday,
      li .count {
        border-color: transparent;
      }

      li .count {
        width: 2.25rem;
        font-size: 0.875rem;
      }

      li .count:hover,
      li .birthday:hover {
        border-color: var(--slate-300);
      }

      li .count:focus-visible,
      li .birthday:focus-visible {
        border-color: var(--red-600);
      }

      .remove {
        display: grid;
        place-content: center;
        width: 1.5rem;
        height: 1.5rem;
        border-radius: 9999px;
        color: var(--slate-500);
        outline: none;
      }

      .remove:hover,
      .remove:focus-visible {
        color: white;
        background: var(--red-500);
      }

      .log {
        display: block;
        max-height: 20rem;
        margin-top: 0.75rem;
        overflow: auto;
        font-size: 0.875rem;
      }

      .log li {
        display: flex;
        gap: 0.75rem;
        padding: 0.375rem 0.75rem;
        border-radius: 0;
        background: none;
        border-bottom: 1px solid var(--slate-100);
      }

      .log .n {
        width: 1.5rem;
        text-align: right;
        color: var(--slate-500);
        font-variant-numeric: tabular-nums;
      }

      .log time {
        font-weight: 500;
        color: var(--slate-500);
      }

      .log .skipped .who {
        text-decoration: line-through;
        color: var(--slate-500);
      }

      .actions {
        display: flex;
        justify-content: flex-end;
        margin-top: 0.75rem;
      }

      .pairing {
        display: flex;
        gap: 1.25rem;
        align-items: center;
      }

      .qr {
        flex: none;
        width: 10rem;
        height: 10rem;
        border-radius: 0.5rem;
        fill: var(--slate-900);
      }

      .code {
        margin-top: 0.5rem;
        font-size: 2rem;
        font-weight: 800;
        letter-spacing: 0.2em;
        color: var(--slate-900);
      }

      .link {
        word-break: break-all;
      }

      .status {
        font-weight: 600;
        color: var(--green-700);
      }

      .text-button {
        font-size: 0.8125rem;
        font-weight: 600;
        color: var(--red-600);
      }

      .text-button:hover {
        text-decoration: underline;
      }

      .added {
        min-height: 1.25rem;
        color: var(--green-700);
      }
    `,
  ];
}

customElements.define("the-menu", TheMenu);
