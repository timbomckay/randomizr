import { LitElement, html, css } from "lit";
import { base } from "../styles/base.js";
import { getStorage, updateStorage, getSettings, updateSettings } from "../utils/index.js";

/** @typedef {import("../utils/storage.js").Person} Person */

/**
 * The menu button by the fullscreen icon, and the dialog it opens for the
 * things you do now and then rather than every round: give everyone a
 * default count, add and remove people. Fires `change` after it changes the people,
 * so the list can reload.
 */
export class TheMenu extends LitElement {
  static properties = {
    count: { state: true },
    added: { state: true },
    people: { state: true },
  };

  constructor() {
    super();
    /** the default count: given to everyone at once, and to new people */
    this.count = getSettings().defaultCount;
    /** name of the person just added, shown as a confirmation */
    this.added = "";
    /** @type {Person[]} everyone, re-read whenever the menu opens */
    this.people = [];
  }

  get dialog() {
    return /** @type {HTMLDialogElement} */ (this.renderRoot.querySelector("dialog"));
  }

  render() {
    return html`
      <button class="open" @click=${this.open} aria-label="Menu" aria-haspopup="dialog">
        <svg aria-hidden="true" viewBox="0 0 24 24">
          <path
            d="M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z"
          />
        </svg>
      </button>

      <dialog aria-labelledby="menu-title" @click=${this.closeOnBackdrop}>
        <header>
          <h2 id="menu-title">Menu</h2>
          <button class="close" @click=${this.close} aria-label="Close menu">
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <path
                d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"
              />
            </svg>
          </button>
        </header>

        <section>
          <h3>Give everyone</h3>
          <p>Sets every count at once, for a new year or after a test run.</p>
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
        </section>

        <section>
          <h3>People</h3>
          <ul>
            ${this.people.map(
              (person) =>
                html`<li>
                  ${person.name}
                  <button
                    type="button"
                    class="remove"
                    aria-label="Remove ${person.name}"
                    @click=${() => this.removePerson(person)}
                  >
                    <svg aria-hidden="true" viewBox="0 0 24 24">
                      <path
                        d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"
                      />
                    </svg>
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
            <input
              class="name"
              type="text"
              name="name"
              placeholder="Name"
              aria-label="Name"
              required
            />
            <button class="button" type="submit">Add</button>
          </form>
          <p class="added" aria-live="polite">${this.added ? `Added ${this.added}` : ""}</p>
        </section>
      </dialog>
    `;
  }

  open() {
    this.added = "";
    this.people = getStorage();
    this.dialog.showModal();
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
    this.people = [...getStorage(), person];
    updateStorage(this.people);

    // stays open, with the name cleared, for adding the next person
    this.added = name;
    const nameInput = form.elements.namedItem("name");
    if (nameInput instanceof HTMLInputElement) {
      nameInput.value = "";
      nameInput.focus();
    }

    this.changed();
  };

  /** @param {Person} person */
  removePerson(person) {
    this.people = getStorage().filter((p) => p.uid !== person.uid);
    updateStorage(this.people);
    this.added = "";
    this.changed();
  }

  static styles = [
    base,
    css`
      :host {
        display: contents;
      }

      .open {
        display: flex;
        padding: 0.25rem;
        border-radius: 1.5rem;
        outline: none;
      }

      .open:focus-visible {
        box-shadow: 0 0 0 2px currentColor;
      }

      dialog {
        width: min(26rem, calc(100vw - 2rem));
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

      section + section {
        margin-top: 1.25rem;
        padding-top: 1.25rem;
        border-top: 1px solid var(--slate-200);
      }

      h3 {
        font-weight: 700;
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
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
        margin-top: 0.75rem;
        max-height: 12rem;
        overflow: auto;
      }

      li {
        display: flex;
        align-items: center;
        gap: 0.25rem;
        padding: 0.25rem 0.25rem 0.25rem 0.75rem;
        border-radius: 9999px;
        font-size: 0.875rem;
        font-weight: 700;
        background: var(--slate-100);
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

      .added {
        min-height: 1.25rem;
        color: var(--green-700);
      }
    `,
  ];
}

customElements.define("the-menu", TheMenu);
