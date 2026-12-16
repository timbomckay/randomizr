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
      <h1>
        <span class="total">${this.total}</span>
        Gifts Randomizr
      </h1>

      ${this.groupsTemplate()}

      <div class="actions">
        <button class="button" type="button" @click="${this.start}">Start</button>
      </div>
    `;
  }

  /** Kids and adults under their own headings, each oldest first. */
  groupsTemplate() {
    const people = byBirth(this.list);
    const { kidsAge } = getSettings();
    const kids = people.filter((p) => isKid(p, kidsAge));
    const adults = people.filter((p) => !isKid(p, kidsAge));
    if (!kids.length || !adults.length) return this.listTemplate(people);
    return html`
      <section>
        <h2>Adults</h2>
        ${this.listTemplate(adults)}
      </section>
      <section>
        <h2>Kids <span class="age">${kidsAge} and under</span></h2>
        ${this.listTemplate(kids)}
      </section>
    `;
  }

  /** @param {Person[]} people */
  listTemplate(people) {
    return html`
      <ul>
        ${repeat(
          people,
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
      :host {
        display: flex;
        flex-direction: column;
        gap: 2.5rem;
      }

      h1 {
        text-align: center;
        font-size: 1.5rem;
        line-height: 2rem;
        font-weight: 800;
        letter-spacing: var(--tracking-tight);
      }

      @media (min-width: 40rem) {
        h1 {
          font-size: 1.875rem;
          line-height: 2.25rem;
        }
      }

      @media (min-width: 48rem) {
        h1 {
          font-size: 2.25rem;
          line-height: 2.5rem;
        }
      }

      section {
        display: grid;
        gap: 1rem;
      }

      h2 {
        font-size: 0.875rem;
        font-weight: 800;
        letter-spacing: 0.05em;
        text-transform: uppercase;
        color: var(--slate-500);
      }

      .age {
        font-weight: 600;
        text-transform: none;
        letter-spacing: normal;
      }

      .total {
        display: inline-block;
        padding: 0.25rem 0.625rem 0.375rem;
        border-radius: var(--radius);
        color: white;
        background: var(--red-600);
        transform: translateY(0.125rem) rotate(-6deg) scale(0.9);
      }

      ul {
        display: grid;
        gap: 1rem;
        overflow: auto;
        font-weight: 700;
      }

      @media (min-width: 40rem) {
        ul {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }
      }

      @media (min-width: 48rem) {
        ul {
          grid-template-columns: repeat(3, minmax(0, 1fr));
        }
      }

      li {
        display: flex;
        align-items: center;
      }

      .qty {
        text-align: right;
        font-size: 0.75rem;
        line-height: 1rem;
        outline: none;
      }

      .name {
        flex: 1;
        margin: 0 0.5rem;
      }

      .actions {
        text-align: center;
      }

      .button {
        display: inline-block;
        padding: 0.5rem 1.25rem;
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
