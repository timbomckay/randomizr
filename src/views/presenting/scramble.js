// The scramble: the name's letters flicker through random letters in random
// Christmas fonts, then lock into place from the middle outward, all in one
// font. Before any letter locks, the number of letters keeps changing too, so
// nobody can count their way to the answer. Tune the feel here.
export const SCRAMBLE = {
  duration: 2000,
  /** share of the time before the first letter locks */
  hold: 0.45,
  /** how often an unlocked letter changes, in ms */
  tick: 70,
  /** how often the letter count changes before the first lock, in ms */
  lengthTick: 260,
  /** the fonts letters flicker through; stand-ins until the new set arrives */
  fonts: [
    `normal 400 1em "The Perfect Christmas"`,
    `normal 400 0.8em "Snowballs"`,
    `normal 900 0.62em system-ui, sans-serif`,
    `italic 700 0.62em Georgia, serif`,
  ],
  /** the font every letter lands in */
  landing: `normal 400 1em "The Perfect Christmas"`,
};

/**
 * @template T
 * @param {T[]} list
 */
const any = (list) => list[Math.floor(Math.random() * list.length)];

/**
 * Plays the scramble inside `el`, ending on `winner`.
 * @param {HTMLElement} el an empty element sized like the landed name
 * @param {string} winner
 * @param {string[]} names everyone still in play: their letters and lengths
 *   are what the scramble flickers through
 * @param {number} [duration]
 * @returns {{ finished: Promise<void>, cancel: () => void }}
 */
export function scramble(el, winner, names, duration = SCRAMBLE.duration) {
  const letters = [...new Set(names.join("").replace(/\s/g, ""))];
  const pool = letters.length ? letters : [...winner.replace(/\s/g, "")];
  const lengths = names.map((n) => [...n].length).filter(Boolean);
  const target = [...winner];

  // the middle letter locks first, then outward a pair at a time
  const middle = (target.length - 1) / 2;
  const far = Math.max(1, Math.ceil(middle));
  const lockAt = target.map(
    (_, i) => SCRAMBLE.hold + (1 - SCRAMBLE.hold) * (Math.abs(i - middle) / far) * 0.95,
  );

  /** @type {HTMLSpanElement[]} */
  let spans = [];
  /** @param {number} count */
  const layout = (count) => {
    if (count === spans.length) return;
    el.replaceChildren();
    spans = Array.from({ length: count }, () => el.appendChild(document.createElement("span")));
  };

  let start = 0;
  let lastTick = -Infinity;
  let lastLength = -Infinity;
  let frame = 0;
  /** @type {() => void} */
  let done = () => {};
  const finished = new Promise((resolve) => (done = () => resolve(undefined)));

  /** @param {number} now */
  const step = (now) => {
    start ||= now;
    const ms = now - start;
    const t = ms / duration;

    if (t < SCRAMBLE.hold) {
      // before anything locks: random lengths, random everything
      if (ms - lastLength >= SCRAMBLE.lengthTick) {
        lastLength = ms;
        layout(any(lengths.length ? lengths : [target.length]));
      }
    } else {
      layout(target.length);
    }

    if (ms - lastTick >= SCRAMBLE.tick || spans.length !== target.length) {
      lastTick = ms;
      spans.forEach((span, i) => {
        const locked = spans.length === target.length && t >= lockAt[i];
        // spaces stay spaces once the real name is laid out
        const space = spans.length === target.length && target[i] === " ";
        if (locked || space) {
          span.textContent = target[i];
          span.style.font = SCRAMBLE.landing;
          span.style.lineHeight = "inherit";
        } else {
          const c = any(pool);
          span.textContent = Math.random() < 0.5 ? c.toUpperCase() : c.toLowerCase();
          span.style.font = any(SCRAMBLE.fonts);
          span.style.lineHeight = "inherit";
        }
      });
    }

    if (t >= 1) {
      done();
      return;
    }
    frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);

  return {
    finished,
    cancel: () => {
      cancelAnimationFrame(frame);
      done();
    },
  };
}
