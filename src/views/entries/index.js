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

  render() {
    return html`
      <header>
        <h1>
          <span class="total">${this.total}</span>
          Gifts Randomizr
        </h1>
        <button class="button" type="button" @click="${this.start}">Start</button>
      </header>

      ${this.listTemplate()}
    `;
  }

  /**
   * One list, adults then kids, each oldest first. Kids carry a tag rather
   * than a heading of their own, which would cost a row on a crowded screen.
   */
  listTemplate() {
    const { kidsAge } = getSettings();
    const people = byBirth(this.list);
    const kids = people.filter((p) => isKid(p, kidsAge));
    const adults = people.filter((p) => !isKid(p, kidsAge));
    return html`
      <ul>
        ${repeat(
          [...adults, ...kids],
          (item) => item.uid,
          (item) =>
            html`<li>
              <input
                class="qty"
                type="number"
                name="quantity"
                min="0"
                max="99"
                placeholder="1"
                aria-label="Gift count for ${item.name}"
                .value="${item.count}"
                @input=${(/** @type {InputEvent} */ e) =>
                  this.handleInput(item.uid, /** @type {HTMLInputElement} */ (e.target).value)}
              />
              <span class="name">${item.name}</span>
              ${kids.includes(item)
                ? html`<span class="kid" title="${kidsAge} and under: draws first">kid</span>`
                : ""}
            </li>`,
        )}
      </ul>
    `;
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
      /* a frosted panel over the artwork, so a long list never lands on it */
      :host {
        display: grid;
        grid-template-rows: auto minmax(0, 1fr);
        gap: 1.25rem;
        width: min(60rem, calc(100vw - 2rem));
        max-height: calc(100vh - 2rem);
        padding: 1.25rem 1.5rem 1.5rem;
        border-radius: 1rem;
        background: rgb(255 255 255 / 0.82);
        backdrop-filter: blur(8px);
        box-shadow: 0 1rem 3rem rgb(0 0 0 / 0.15);
      }

      /* on a phone, clear the ⋮ in the corner */
      @media (max-width: 40rem) {
        :host {
          margin-top: 2.5rem;
          max-height: calc(100vh - 4.5rem);
        }
      }

      header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 1rem;
      }

      h1 {
        font-size: 1.5rem;
        line-height: 2rem;
        font-weight: 800;
        letter-spacing: var(--tracking-tight);
      }

      @media (min-width: 48rem) {
        h1 {
          font-size: 1.875rem;
          line-height: 2.25rem;
        }
      }

      .total {
        display: inline-block;
        padding: 0.25rem 0.625rem 0.375rem;
        border-radius: var(--radius);
        color: white;
        background: var(--red-600);
        transform: translateY(0.125rem) rotate(-6deg) scale(0.9);
      }

      /* as many columns as fit; scrolls inside the panel if it still overflows */
      ul {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr));
        gap: 0.375rem 1.5rem;
        overflow: auto;
        font-weight: 700;
      }

      li {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        min-width: 0;
        padding: 0.125rem 0;
      }

      .qty {
        width: 1.75rem;
        text-align: right;
        font-size: 0.75rem;
        line-height: 1rem;
        color: var(--slate-500);
        outline: none;
      }

      .qty:focus-visible {
        color: var(--red-600);
      }

      .name {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .kid {
        flex: none;
        padding: 0 0.375rem;
        border-radius: 9999px;
        font-size: 0.625rem;
        line-height: 1rem;
        color: white;
        background: var(--green-700);
      }

      .button {
        flex: none;
        padding: 0.5rem 1.5rem;
        border-radius: var(--radius);
        font-weight: 700;
        letter-spacing: var(--tracking-tight);
        color: white;
        background: var(--red-600);
      }

      .button:hover {
        background: var(--red-800);
      }
    `,
  ];
}

customElements.define("the-entries", TheEntries);
