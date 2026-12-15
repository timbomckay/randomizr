import { LitElement, html, css } from "lit";
import { repeat } from "lit/directives/repeat.js";
import { base } from "../../styles/base.js";
import { getStorage, updateStorage, getSettings, updateSettings } from "../../utils/index.js";

/** @typedef {import("../../utils/storage.js").Person} Person */

export class TheEntries extends LitElement {
  static properties = {
    list: { state: true },
    name: { state: true },
    count: { state: true },
  };

  constructor() {
    super();
    this.list = getStorage();
    this.name = "";
    /** the default count: given to everyone at once, and to new people */
    this.count = getSettings().defaultCount;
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

      <ul @click="${this._clickHandler}">
        ${repeat(
          this.list,
          (item) => item.name,
          (item, index) => html`<li>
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
            <button
              type="button"
              key=${index}
              data-remove=${item.name}
              class="remove"
              aria-label="Remove ${item.name}"
            >
              <svg aria-hidden="true" viewBox="0 0 512 512">
                <path
                  d="M443.6 387.1L312.4 255.4l131.5-130c5.4-5.4 5.4-14.2 0-19.6l-37.4-37.6c-2.6-2.6-6.1-4-9.8-4-3.7 0-7.2 1.5-9.8 4L256 197.8 124.9 68.3c-2.6-2.6-6.1-4-9.8-4-3.7 0-7.2 1.5-9.8 4L68 105.9c-5.4 5.4-5.4 14.2 0 19.6l131.5 130L68.4 387.1c-2.6 2.6-4.1 6.1-4.1 9.8 0 3.7 1.4 7.2 4.1 9.8l37.4 37.6c2.7 2.7 6.2 4.1 9.8 4.1 3.5 0 7.1-1.3 9.8-4.1L256 313.1l130.7 131.1c2.7 2.7 6.2 4.1 9.8 4.1 3.5 0 7.1-1.3 9.8-4.1l37.4-37.6c2.6-2.6 4.1-6.1 4.1-9.8-.1-3.6-1.6-7.1-4.2-9.7z"
                ></path>
              </svg>
            </button>
          </li>`,
        )}
      </ul>

      <form @submit="${this.addName}">
        <input
          class="count"
          max="99"
          min="1"
          name="count"
          type="number"
          aria-label="Gift count"
          .value=${this.count}
        />
        <input
          class="new-name"
          placeholder="Name"
          name="name"
          type="text"
          aria-label="Name"
          required
          .value=${this.name}
        />
        <button class="button button--small" type="submit">Add Name</button>
      </form>

      <form class="everyone" @submit="${this.giveEveryone}">
        <label>
          Give everyone
          <input
            class="count"
            max="99"
            min="0"
            name="count"
            type="number"
            aria-label="Gift count for everyone"
            .value=${this.count}
          />
          gifts
        </label>
        <button class="button button--small" type="submit">Apply</button>
      </form>

      <div class="actions">
        <button class="button" type="button" @click="${this.start}">Show</button>
      </div>
    `;
  }

  start() {
    this.dispatchEvent(new CustomEvent("start"));
  }

  /** @param {SubmitEvent} e */
  addName = (e) => {
    e.preventDefault();

    const form = /** @type {HTMLFormElement} */ (e.target);
    const data = new FormData(form);

    /** @type {Person} */
    const person = {
      uid: crypto.randomUUID(),
      name: String(data.get("name") ?? ""),
      count: String(data.get("count") ?? ""),
    };

    this.list = [...this.list, person];

    // clear the name, keep the count for the next person
    const nameInput = form.elements.namedItem("name");
    if (nameInput instanceof HTMLInputElement) nameInput.value = "";

    updateStorage(this.list);
  };

  /**
   * Sets every person's gift count to one number, and remembers it for next
   * time and for people added after.
   * @param {SubmitEvent} e
   */
  giveEveryone = (e) => {
    e.preventDefault();

    const data = new FormData(/** @type {HTMLFormElement} */ (e.target));
    const count = String(Math.max(0, parseInt(String(data.get("count"))) || 0));

    this.count = count;
    this.list = this.list.map((person) => ({ ...person, count }));

    updateStorage(this.list);
    updateSettings({ defaultCount: count });
  };

  /** @param {Event} e */
  _clickHandler(e) {
    // the click usually lands on the icon's <path>, not the button itself
    const button = /** @type {Element} */ (e.target).closest("[data-remove]");
    const remove = button instanceof HTMLElement ? button.dataset.remove : undefined;

    if (remove != null) {
      this.list = this.list.filter((i) => i.name !== remove);

      updateStorage(this.list);
    }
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

      .remove {
        display: grid;
        place-content: center;
        width: 1rem;
        height: 1rem;
        border-radius: 9999px;
        font-size: 0.75rem;
        color: var(--slate-300);
        outline: none;
        transform: scale(0.75);
        transition: all 150ms;
      }

      .remove:hover,
      .remove:focus-visible {
        color: white;
        background: var(--red-500);
        transform: scale(1);
      }

      form {
        display: flex;
        width: 100%;
        max-width: 24rem;
        margin: 0 auto;
      }

      .count {
        text-align: right;
      }

      .everyone {
        justify-content: center;
        align-items: center;
        gap: 1rem;
        font-size: 0.875rem;
        font-weight: 700;
      }

      .everyone .count {
        width: 3rem;
        margin: 0 0.25rem;
        border-bottom: 2px solid;
        text-align: center;
        outline: none;
      }

      .everyone .count:focus-visible {
        border-color: var(--red-600);
      }

      .new-name {
        flex: auto;
        margin: 0 1rem 0 0.5rem;
        border-bottom: 2px solid;
        font-weight: 700;
        outline: none;
        transition: border-color 150ms;
      }

      .new-name:hover {
        border-color: currentColor;
      }

      .new-name:focus-visible {
        border-color: var(--red-600);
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

      .button--small {
        padding: 0.25rem 0.625rem;
        font-size: 0.75rem;
        line-height: 1rem;
      }
    `,
  ];
}

customElements.define("the-entries", TheEntries);
