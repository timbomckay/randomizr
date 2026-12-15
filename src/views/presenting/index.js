import { LitElement, html, css } from "lit";
import { base } from "../../styles/base.js";
import { stackGenerator, getStorage, updateStorage } from "../../utils/index.js";
import "../../components/the-clock.js";

export class ThePresenting extends LitElement {
  static properties = {
    list: { state: true },
    history: { state: true },
    active: { state: true },
  };

  constructor() {
    super();
    this.list = getStorage();
    /** @type {string[]} */
    this.history = [];
    /** @type {string | undefined} */
    this.active = undefined;
    this.stack = stackGenerator();
    this.total = 0;
  }

  get identity() {
    return this.list.find((i) => i.uid === this.active);
  }

  connectedCallback() {
    super.connectedCallback();

    this.total = this.list.map((x) => parseInt(x.count)).reduce((acc, curr) => acc + curr, 0);

    this.addEventListener("click", this._handleClick);
    this.addEventListener("keydown", this._handleKeydown);

    this._draw();
  }

  disconnectedCallback() {
    this.removeEventListener("click", this._handleClick);
    this.removeEventListener("keydown", this._handleKeydown);

    super.disconnectedCallback();
  }

  titleTemplate() {
    if (this.identity == null) {
      return html`<h1 class="ending">Merry Christmas</h1>`;
    }

    return html`
      <h1>${this.identity.name}</h1>
      <h2>
        ${Number(this.identity.count)
          ? this.identity.count + " gifts remaining"
          : "Last One Make It Count"}
      </h2>
    `;
  }

  clockTemplate() {
    return html`<div class="status">
      <the-clock></the-clock>
      <span>${this.history.length}/${this.total}</span>
    </div>`;
  }

  render() {
    return html`${this.titleTemplate()}${this.clockTemplate()}`;
  }

  end() {
    this.dispatchEvent(new CustomEvent("end"));
  }

  _draw() {
    this.active = this.stack.next().value ?? undefined;

    if (this.active != null) {
      // reassign rather than push: Lit compares state by identity, so an
      // in-place mutation would not queue an update
      this.history = [...this.history, this.active];

      const target = this.list.find((i) => i.uid === this.active);

      if (target) target.count = String(Number(target.count) - 1);

      updateStorage(this.list);
    }
  }

  _handleClick = () => {
    this._draw();
  };

  /** @param {KeyboardEvent} e */
  _handleKeydown = (e) => {
    switch (e.key) {
      case "Escape":
        this.end();
        break;
      case " ":
      case "ArrowRight":
      case "Enter":
      case "Tab":
        this._draw();
        break;
      default:
        break;
    }
  };

  static styles = [
    base,
    css`
      :host {
        position: absolute;
        inset: 0;
        display: grid;
        place-content: center;
        user-select: none;
      }

      h1 {
        margin-bottom: 1.5rem;
        text-align: center;
        font-family: "The Perfect Christmas";
        font-weight: normal;
        font-size: 22.5vw;
        line-height: 0.75;
      }

      h1.ending {
        font-size: 10rem;
      }

      h2 {
        text-align: center;
        font-size: 1.5rem;
        line-height: 2rem;
        font-weight: 600;
      }

      .status {
        position: absolute;
        right: 0;
        bottom: 0;
        left: 0;
        display: flex;
        justify-content: space-between;
        padding: 0.5rem 1rem;
        font-size: 0.75rem;
        line-height: 1rem;
        font-weight: 700;
        background: color-mix(in oklab, var(--slate-950) 60%, transparent);
      }
    `,
  ];
}

customElements.define("the-presenting", ThePresenting);
