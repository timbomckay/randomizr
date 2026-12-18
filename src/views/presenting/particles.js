// The particle reveal, after ICS's "particle DOM" demo
// (https://ics.media/en/entry/221216/): every few pixels of the name become a
// particle. The last name blows apart along a smooth swirl, and the next one
// gathers out of it, sweeping in from left to right. Drawn on one canvas, not
// thousands of elements, so a TV keeps up. Tune the feel here.
export const PARTICLES = {
  /** the whole reveal, in ms, from the first particle leaving to the last landing */
  duration: 2600,
  /** how long one particle takes to fly in or out, in ms */
  flight: 1100,
  /** how far the swirl throws particles, as a share of the screen */
  spread: 0.4,
  /**
   * ms at the end where the real name fades in over the gathered particles,
   * so the dots never show on their own
   */
  settle: 400,
  /** px between sampled particles, at 1280 wide; scales with the screen */
  gap: 1.5,
  /** particle size, as a share of the gap: over 1 they overlap into solid text */
  size: 1.3,
  /** share of particles drawn in gold instead of white */
  gold: 0.12,
  colors: { white: "#ffffff", gold: "#f3d27a" },
};

/** @typedef {{ x: number, y: number, a: number }} Point */

/**
 * Waits for the font an element's text is set in. A font loads the first time
 * the page uses it, so without this the first name samples the fallback.
 * @param {Element} el
 */
export async function loadFont(el) {
  const style = getComputedStyle(el);
  const font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  try {
    await document.fonts.load(font, el.textContent ?? "");
  } catch {
    // a font that can't load falls back; the particles follow the fallback
  }
}

/**
 * Where an element's text sits, as points a few pixels apart: each word is
 * drawn onto a hidden canvas exactly where the page lays it out, then read
 * back pixel by pixel.
 * @param {Element} el the name, already laid out (it may be invisible)
 * @param {DOMRect} box the canvas the points are for
 * @returns {Point[]}
 */
export function sampleText(el, box) {
  const gap = Math.max(1, PARTICLES.gap * (box.width / 1280));
  const w = Math.ceil(box.width);
  const h = Math.ceil(box.height);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx || w === 0 || h === 0) return [];

  const style = getComputedStyle(el);
  ctx.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  ctx.fillStyle = "#fff";
  ctx.textBaseline = "alphabetic";

  // word by word, at the place the page put each one, so wrapped names
  // come out on the same lines
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent ?? "";
    for (const match of text.matchAll(/\S+/g)) {
      const start = match.index ?? 0;
      range.setStart(node, start);
      range.setEnd(node, start + match[0].length);
      const rect = range.getBoundingClientRect();
      const ascent = ctx.measureText(match[0]).fontBoundingBoxAscent;
      ctx.fillText(match[0], rect.left - box.left, rect.top - box.top + ascent);
    }
  }

  const data = ctx.getImageData(0, 0, w, h).data;
  /** @type {Point[]} */
  const points = [];
  for (let fy = 0; fy < h; fy += gap) {
    for (let fx = 0; fx < w; fx += gap) {
      const x = Math.round(fx);
      const y = Math.round(fy);
      if (x >= w || y >= h) continue;
      const a = data[(y * w + x) * 4 + 3];
      if (a > 20) points.push({ x, y, a: a / 255 });
    }
  }
  return points;
}

/**
 * A smooth swirl across the screen, like Perlin noise: points near each other
 * are thrown in nearly the same direction, so particles move in waves.
 * @param {number} x 0 to 1 across
 * @param {number} y 0 to 1 down
 * @param {number} seed
 */
function swirl(x, y, seed) {
  return (
    Math.sin(x * 5.1 + seed) * Math.cos(y * 3.7 - seed * 1.3) +
    0.5 * Math.sin((x + y) * 7.3 + seed * 2.1)
  );
}

/** @param {number} t */
const easeInOutExpo = (t) =>
  t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? 2 ** (20 * t - 10) / 2 : (2 - 2 ** (-20 * t + 10)) / 2;

/** @param {number} t */
const easeOutExpo = (t) => (t >= 1 ? 1 : 1 - 2 ** (-10 * t));

/**
 * @typedef {object} Particle
 * @property {number} x where it rests, on the name
 * @property {number} y
 * @property {number} a its opacity at rest
 * @property {number} dx how far the swirl throws it
 * @property {number} dy
 * @property {number} delay ms before it moves
 * @property {boolean} gold
 */

/**
 * @param {Point[]} points
 * @param {DOMRect} box
 * @param {number} seed
 * @param {number} sweep ms the left-to-right stagger takes
 * @param {number} lead ms before the first particle moves
 * @returns {Particle[]}
 */
function prepare(points, box, seed, sweep, lead) {
  const reach = Math.max(box.width, box.height) * PARTICLES.spread;
  const jitter = 12 * (box.width / 1280);
  return points.map(({ x, y, a }) => {
    const nx = x / box.width;
    const ny = y / box.height;
    // further right, further thrown: the sweep fans out as it goes
    const amp = reach * (0.5 + nx);
    return {
      x,
      y,
      a,
      dx: amp * swirl(nx * 0.8, ny * 0.6, seed) + jitter * (Math.random() - 0.5),
      dy: amp * 0.6 * swirl(nx * 0.6, ny * 0.4, seed + 9) + jitter * (Math.random() - 0.5),
      delay: lead + nx * sweep + Math.random() * 200,
      gold: Math.random() < PARTICLES.gold,
    };
  });
}

/**
 * Plays the reveal on `canvas`: `from` blows away, `to` gathers in.
 * @param {HTMLCanvasElement} canvas covering the box the points were sampled in
 * @param {Point[]} from the name leaving (empty on the first draw)
 * @param {Point[]} to the name arriving
 * @returns {{ finished: Promise<void>, cancel: () => void }}
 */
export function particles(canvas, from, to) {
  const box = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(box.width * dpr);
  canvas.height = Math.round(box.height * dpr);
  const ctx = canvas.getContext("2d");
  const gap = Math.max(1, PARTICLES.gap * (box.width / 1280));
  const size = PARTICLES.size * gap;

  const { duration, flight } = PARTICLES;
  const seed = Math.random() * 100;
  // the old name starts leaving at once; the new one starts gathering as
  // it clears, and the sweep fills what's left of the time
  const leaving = prepare(from, box, seed, 300, 0);
  const lead = from.length ? 250 : 0;
  // every particle lands before the settle, so the crossfade never shows
  // the name ahead of its particles
  const sweep = Math.max(0, duration - PARTICLES.settle - flight - lead - 200);
  const arriving = prepare(to, box, seed + 3, sweep, lead);

  let start = 0;
  let frame = 0;
  /** @type {() => void} */
  let done = () => {};
  const finished = new Promise((resolve) => (done = () => resolve(undefined)));

  // particles are batched by colour and by opacity, one path each, so a
  // frame is a few dozen fills rather than thousands
  const LEVELS = 8;
  /** @type {Path2D[]} */
  let paths = [];

  /**
   * @param {Particle[]} list
   * @param {number} ms
   * @param {boolean} out
   */
  const plot = (list, ms, out) => {
    for (const p of list) {
      const t = Math.min(1, Math.max(0, (ms - p.delay) / flight));
      // 0 at rest on the name, 1 thrown fully out
      const away = out ? easeOutExpo(t) : 1 - easeInOutExpo(t);
      const alpha = p.a * (1 - away);
      if (alpha <= 0.02) continue;
      const level = Math.min(LEVELS - 1, Math.floor(alpha * LEVELS));
      paths[(p.gold ? LEVELS : 0) + level].rect(
        p.x + p.dx * away - size / 2,
        p.y + p.dy * away - size / 2,
        size,
        size,
      );
    }
  };

  /** @param {number} now */
  const step = (now) => {
    start ||= now;
    const ms = now - start;
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, box.width, box.height);
      paths = Array.from({ length: LEVELS * 2 }, () => new Path2D());
      plot(leaving, ms, true);
      plot(arriving, ms, false);
      paths.forEach((path, i) => {
        ctx.fillStyle = i >= LEVELS ? PARTICLES.colors.gold : PARTICLES.colors.white;
        ctx.globalAlpha = ((i % LEVELS) + 1) / LEVELS;
        ctx.fill(path);
      });
    }
    if (ms >= duration) {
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
