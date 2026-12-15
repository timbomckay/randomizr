import { LitElement } from "lit";

/** Elapsed time since presenting started: mm:ss, then hh:mm after an hour. */
export class TheClock extends LitElement {
  static properties = {
    value: { state: true },
  };

  constructor() {
    super();
    this.value = 0;
    this.hours = false;
    /** @type {ReturnType<typeof setInterval> | undefined} */
    this.timer = undefined;
  }

  connectedCallback() {
    super.connectedCallback();

    // Start a timer when the host is connected
    this.timer = setInterval(() => {
      this.value++;
    }, 1000); // increment each second
  }

  disconnectedCallback() {
    // Clear the timer when the host is disconnected
    clearInterval(this.timer);
    this.timer = undefined;
    super.disconnectedCallback();
  }

  render() {
    const num = this.value;
    const pad = (/** @type {number} */ n) => ("00" + n).slice(-2);
    const hours = Math.floor(num / 60);
    const min = num % 60;
    return pad(hours) + ":" + pad(min);
  }

  /** @param {Map<string, unknown>} changedProperties */
  updated(changedProperties) {
    if (changedProperties.has("value") && !this.hours && this.value >= 3600) {
      this.hours = true;
      this.value = 60;

      clearInterval(this.timer);

      this.timer = setInterval(() => {
        this.value++;
      }, 60 * 1000); // increment each minute
    }
  }
}

customElements.define("the-clock", TheClock);
