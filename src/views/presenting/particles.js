// The particle reveal, after ICS's "particle DOM" demo
// (https://ics.media/en/entry/221216/): every pixel of the name is a
// particle, with that pixel's own opacity. The last name blows apart along a
// smooth swirl and the next one gathers out of it, sweeping in from left to
// right. Landed, the particles are the name itself, pixel for pixel.
//
// Tens of thousands of particles is too many to draw one shape at a time, so
// each frame they're written straight into the canvas's pixels and put on
// screen in one go. Tune the feel here.
export const PARTICLES = {
  /** the whole reveal, in ms, from the first particle leaving to the last landing */
  duration: 2600,
  /** how long one particle takes to fly in or out, in ms */
  flight: 1100,
  /** how far the swirl throws particles, as a share of the screen */
  spread: 0.4,
  /**
   * ms at the end where the page's own name fades in over the landed
   * particles. They match it almost exactly, so this only hides tiny
   * differences in how the two draw the text.
   */
  settle: 200,
  /**
   * The most particles one name may have. A bigger name skips pixels in an
   * even grid to stay under it, so a slow TV keeps up.
   */
  limit: 180000,
  /** share of particles that glint gold while they fly; all land white */
  gold: 0.15,
  colors: { white: [255, 255, 255], gold: [243, 210, 122] },
};

/**
 * A name as particles: where each sits on the canvas, in device pixels, and
 * its opacity (0 to 255).
 * @typedef {{ x: Uint16Array, y: Uint16Array, a: Uint8Array, count: number }} Sample
 */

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
 * Turns an element's text into particles: each word is drawn onto a hidden
 * canvas exactly where the page lays it out, at the screen's full
 * resolution, then read back pixel by pixel.
 * @param {Element | null} el the name, already laid out (it may be invisible);
 *   none gives no particles
 * @param {DOMRect} box the canvas the particles are for
 * @returns {Sample}
 */
export function sampleText(el, box) {
  const dpr = window.devicePixelRatio || 1;
  const w = Math.round(box.width * dpr);
  const h = Math.round(box.height * dpr);
  const empty = { x: new Uint16Array(), y: new Uint16Array(), a: new Uint8Array(), count: 0 };
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!el || !ctx || w === 0 || h === 0) return empty;

  const style = getComputedStyle(el);
  ctx.scale(dpr, dpr);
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
  let ink = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] > 0) ink++;
  // over the limit: every second (or third...) pixel each way
  const step = Math.max(1, Math.ceil(Math.sqrt(ink / PARTICLES.limit)));
  const most = Math.ceil(ink / (step * step)) + w + h;
  const x = new Uint16Array(most);
  const y = new Uint16Array(most);
  const a = new Uint8Array(most);
  let count = 0;
  for (let py = 0; py < h; py += step) {
    for (let px = 0; px < w; px += step) {
      const alpha = data[(py * w + px) * 4 + 3];
      if (alpha === 0 || count >= most) continue;
      x[count] = px;
      y[count] = py;
      a[count] = alpha;
      count++;
    }
  }
  return { x, y, a, count };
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

/**
 * An easing curve looked up from a table: the same curve for tens of
 * thousands of particles a frame is too much to work out each time.
 * @param {(t: number) => number} ease
 */
function table(ease) {
  const SIZE = 1024;
  const values = new Float32Array(SIZE + 1);
  for (let i = 0; i <= SIZE; i++) values[i] = ease(i / SIZE);
  return (/** @type {number} */ t) => values[Math.round(Math.min(1, Math.max(0, t)) * SIZE)];
}

const easeInOutExpo = table((t) =>
  t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? 2 ** (20 * t - 10) / 2 : (2 - 2 ** (-20 * t + 10)) / 2,
);
const easeOutExpo = table((t) => (t >= 1 ? 1 : 1 - 2 ** (-10 * t)));

/**
 * Where each particle is thrown, and when it moves.
 * @param {Sample} sample
 * @param {number} w canvas width, device px
 * @param {number} h canvas height, device px
 * @param {number} seed
 * @param {number} sweep ms the left-to-right stagger takes
 * @param {number} lead ms before the first particle moves
 */
function prepare(sample, w, h, seed, sweep, lead) {
  const { count } = sample;
  const dx = new Float32Array(count);
  const dy = new Float32Array(count);
  const delay = new Float32Array(count);
  const gold = new Uint8Array(count);
  const reach = Math.max(w, h) * PARTICLES.spread;
  const jitter = 12 * (w / 1280);
  for (let i = 0; i < count; i++) {
    const nx = sample.x[i] / w;
    const ny = sample.y[i] / h;
    // further right, further thrown: the sweep fans out as it goes
    const amp = reach * (0.5 + nx);
    dx[i] = amp * swirl(nx * 0.8, ny * 0.6, seed) + jitter * (Math.random() - 0.5);
    dy[i] = amp * 0.6 * swirl(nx * 0.6, ny * 0.4, seed + 9) + jitter * (Math.random() - 0.5);
    delay[i] = lead + nx * sweep + Math.random() * 200;
    gold[i] = Math.random() < PARTICLES.gold ? 1 : 0;
  }
  return { ...sample, dx, dy, delay, gold };
}

/** whether this machine stores a pixel's bytes back to front (almost all do) */
const LITTLE = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;
/**
 * One colour as a pixel in the canvas's own byte order, with no opacity yet.
 * @param {number[]} rgb
 */
const pixel = ([r, g, b]) =>
  LITTLE ? (b << 16) | (g << 8) | r : ((r << 24) | (g << 16) | (b << 8)) >>> 0;

/**
 * Plays the reveal on `canvas`: `from` blows away, `to` gathers in.
 * @param {HTMLCanvasElement} canvas covering the box the names were sampled in
 * @param {Sample} from the name leaving (empty on the first draw)
 * @param {Sample} to the name arriving
 * @returns {{ finished: Promise<void>, cancel: () => void }}
 */
export function particles(canvas, from, to) {
  const box = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const w = Math.round(box.width * dpr);
  const h = Math.round(box.height * dpr);
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  const image = ctx?.createImageData(w, h);
  const pixels = image ? new Uint32Array(image.data.buffer) : new Uint32Array();

  const { duration, flight, settle } = PARTICLES;
  const seed = Math.random() * 100;
  // the old name starts leaving at once; the new one starts gathering as it
  // clears, and every particle lands before the settle
  const lead = from.count ? 250 : 0;
  const sweep = Math.max(0, duration - settle - flight - lead - 200);
  const leaving = prepare(from, w, h, seed, 300, 0);
  const arriving = prepare(to, w, h, seed + 3, sweep, lead);
  const white = pixel(PARTICLES.colors.white);
  const gold = pixel(PARTICLES.colors.gold);
  const ALPHA = LITTLE ? 24 : 0;

  let start = 0;
  let frame = 0;
  /** @type {() => void} */
  let done = () => {};
  const finished = new Promise((resolve) => (done = () => resolve(undefined)));

  /**
   * @param {ReturnType<typeof prepare>} p
   * @param {number} ms
   * @param {boolean} out
   */
  const plot = (p, ms, out) => {
    for (let i = 0; i < p.count; i++) {
      const t = (ms - p.delay[i]) / flight;
      // 0 at rest on the name, 1 thrown fully out
      const away = out ? easeOutExpo(t) : 1 - easeInOutExpo(t);
      const alpha = (p.a[i] * (1 - away)) | 0;
      if (alpha < 4) continue;
      const x = (p.x[i] + p.dx[i] * away + 0.5) | 0;
      const y = (p.y[i] + p.dy[i] * away + 0.5) | 0;
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      const at = y * w + x;
      // where particles cross, the stronger one shows
      if (((pixels[at] >>> ALPHA) & 255) >= alpha) continue;
      // gold only glints in flight: every particle lands white
      const colour = p.gold[i] && away > 0.03 ? gold : white;
      pixels[at] = (colour | ((alpha & 255) << ALPHA)) >>> 0;
    }
  };

  /** @param {number} now */
  const step = (now) => {
    start ||= now;
    const ms = now - start;
    if (ctx && image) {
      pixels.fill(0);
      plot(leaving, ms, true);
      plot(arriving, ms, false);
      ctx.putImageData(image, 0, 0);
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
