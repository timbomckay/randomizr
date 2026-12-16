import { LitElement, html, css } from "lit";
import { repeat } from "lit/directives/repeat.js";
import { base } from "../../styles/base.js";
import { getStorage, updateStorage, getSettings, isKid, byBirth } from "../../utils/index.js";

/** @typedef {import("../../utils/storage.js").Person} Person */

export class TheEntries extends LitElement {
  static properties = {
    list: { state: true },
  };

  constructor() {
    super();
    this.list = getStorage();
  }

  get total() {
    return this.list.map((i) => parseInt(i.count) || 0).reduce((a, b) => a + b, 0);
  }

  connectedCallback() {
    super.connectedCallback();
    this.resizer.observe(this);
    // the script face changes every name's width once it loads
    document.fonts.ready.then(() => this.fit());
  }

  disconnectedCallback() {
    this.resizer.disconnect();
    super.disconnectedCallback();
  }

  /** Re-fit the names whenever the screen changes size. */
  resizer = new ResizeObserver(() => this.fit());

  updated() {
    this.fit();
  }

  /**
   * Sizes the names to fill the space they have: as large as fits, so a
   * small family reads from across the room and a big one still fits.
   */
  fit() {
    const box = /** @type {HTMLElement | null} */ (this.renderRoot.querySelector(".names"));
    if (!box) return;
    let size = Math.min(innerHeight * 0.14, innerWidth * 0.09);
    const smallest = 22;
    box.style.setProperty("--name", `${size}px`);
    while (box.scrollHeight > box.clientHeight && size > smallest) {
      size = Math.max(smallest, size * 0.93);
      box.style.setProperty("--name", `${size}px`);
    }
  }

  render() {
    const people = this.list.length;
    return html`
      <p class="summary">
        ${people === 1 ? "1 person" : `${people} people`},
        ${this.total === 1 ? "1 gift" : `${this.total} gifts`}
      </p>

      ${this.namesTemplate()}

      <button class="start" type="button" @click="${this.start}">Start</button>
    `;
  }

  /**
   * Everyone signs the card: kids first, since they open first, then the
   * adults, each oldest first. One quiet line marks where the adults start.
   */
  namesTemplate() {
    const { kidsAge } = getSettings();
    const people = byBirth(this.list);
    const kids = people.filter((p) => isKid(p, kidsAge));
    const adults = people.filter((p) => !isKid(p, kidsAge));
    const split = kids.length > 0 && adults.length > 0;
    return html`
      <div class="names">
        <ul>
          ${repeat(split ? kids : people, (p) => p.uid, (p) => this.nameTemplate(p))}
        </ul>
        ${split
          ? html`<p class="turn">Kids ${kidsAge} and under open first, then everyone else</p>
              <ul>
                ${repeat(adults, (p) => p.uid, (p) => this.nameTemplate(p))}
              </ul>`
          : ""}
      </div>
    `;
  }

  /** @param {Person} person */
  nameTemplate(person) {
    return html`<li>
      <span class="name">${person.name}</span>
      <input
        class="count"
        type="number"
        min="0"
        max="99"
        placeholder="1"
        aria-label="Gift count for ${person.name}"
        .value="${person.count}"
        @input=${(/** @type {InputEvent} */ e) =>
          this.handleInput(person.uid, /** @type {HTMLInputElement} */ (e.target).value)}
      />
    </li>`;
  }

  start() {
    this.dispatchEvent(new CustomEvent("start"));
  }

  /** Re-reads the people, after the menu changes them. */
  reload() {
    this.list = getStorage();
  }

  /**
   * @param {string} uid
   * @param {string} count
   */
  handleInput(uid, count) {
    const target = this.list.find((i) => i.uid === uid);

    if (target == null) {
      return;
    }

    target.count = count;

    this.requestUpdate();
    updateStorage(this.list);
  }

  static styles = [
    base,
    css`
      :host {
        --pine: #0f3d2e;
        --snow: #f7faf8;
        --gold: #e9b949;
        --holly: #d92b3a;
        --frost: #a9cbbe;

        display: grid;
        grid-template-rows: auto minmax(0, 1fr) auto;
        justify-items: center;
        gap: 1.5rem;
        width: calc(100vw - 2rem);
        height: calc(100vh - 2rem);
        padding: 1.5rem 2rem 2rem;
        color: var(--snow);
        text-align: center;
      }

      .summary {
        font-size: clamp(1rem, 2.2vh, 1.75rem);
        color: var(--frost);
      }

      /* the names take every bit of room between the summary and Start;
         fit() picks the largest size that still fits */
      .names {
        --name: 4rem;
        display: flex;
        flex-direction: column;
        justify-content: center;
        gap: calc(var(--name) * 0.35);
        width: min(100%, 92vw);
        overflow: hidden;
      }

      ul {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: calc(var(--name) * 0.1) calc(var(--name) * 0.55);
      }

      li {
        display: flex;
        align-items: flex-start;
        gap: calc(var(--name) * 0.04);
      }

      .name {
        font-family: "The Perfect Christmas";
        font-size: var(--name);
        line-height: 1.05;
        white-space: nowrap;
      }

      /* the count rides at the name's shoulder, like a tag on a present */
      .count {
        width: 1.6em;
        margin-top: calc(var(--name) * 0.12);
        padding: 0 0.1em;
        border-radius: 0.25em;
        font-size: max(0.875rem, calc(var(--name) * 0.26));
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        text-align: center;
        color: var(--gold);
        outline: none;
        appearance: textfield;
        -moz-appearance: textfield;
      }

      .count::-webkit-inner-spin-button,
      .count::-webkit-outer-spin-button {
        -webkit-appearance: none;
        margin: 0;
      }

      .count:hover {
        background: rgb(233 185 73 / 0.12);
      }

      .count:focus-visible {
        color: var(--pine);
        background: var(--gold);
      }

      .turn {
        font-size: max(0.875rem, calc(var(--name) * 0.22));
        font-style: italic;
        color: var(--frost);
      }

      .start {
        padding: 0.55em 2.5em;
        border-radius: 9999px;
        font-size: clamp(1.125rem, 2.6vh, 2rem);
        font-weight: 800;
        color: white;
        background: var(--holly);
        box-shadow: 0 0.5rem 1.5rem rgb(0 0 0 / 0.3);
      }

      .start:hover {
        background: #b81f2d;
      }

      .start:focus-visible {
        outline: 3px solid var(--gold);
        outline-offset: 3px;
      }
    `,
  ];
}

customElements.define("the-entries", TheEntries);
