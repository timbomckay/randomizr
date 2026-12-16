import { isKid } from "./groups.js";


/** A gap longer than this is a break (lunch, a phone call), not unwrapping. */
const BREAK = 10 * 60 * 1000;

/** Year-on-year changes smaller than this aren't worth saying. */
const NOTABLE = 1.25;

/** @param {number} ms */
export function duration(ms) {
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${s % 60}s`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

/**
 * How long each gift took: from its draw to the next draw, skips included
 * (a skip is the next name coming up). Breaks and the last gift have no
 * time.
 * @param {import("./storage.js").Draw[]} draws
 * @returns {{ uid: string, at: number, ms: number | undefined }[]} gifts in order, skips left out
 */
function timed(draws) {
  const all = [...draws].sort((a, b) => a.at.localeCompare(b.at));
  /** @type {{ uid: string, at: number, ms: number | undefined }[]} */
  const gifts = [];
  all.forEach((draw, i) => {
    if (draw.skipped) return;
    const at = Date.parse(draw.at);
    const next = all[i + 1] ? Date.parse(all[i + 1].at) - at : undefined;
    gifts.push({ uid: draw.uid, at, ms: next !== undefined && next <= BREAK ? next : undefined });
  });
  return gifts;
}

/** @param {number[]} values */
const mean = (values) => values.reduce((a, b) => a + b, 0) / values.length;

/**
 * Each person's average time per gift, for those with a timed gift.
 * @param {ReturnType<typeof timed>} gifts
 */
function averages(gifts) {
  /** @type {Map<string, number[]>} */
  const times = new Map();
  for (const { uid, ms } of gifts) {
    if (ms === undefined) continue;
    times.set(uid, [...(times.get(uid) ?? []), ms]);
  }
  // with enough data, only count people with two or more timed gifts, so
  // one quick gift doesn't make someone the quickest
  const enough = [...times.values()].some((t) => t.length >= 2);
  return new Map(
    [...times].filter(([, t]) => !enough || t.length >= 2).map(([uid, t]) => [uid, mean(t)]),
  );
}

/**
 * "2× slower than last year", or nothing if the change is small.
 * @param {number} now
 * @param {number | undefined} before
 * @param {string} [slower] word for a bigger number
 * @param {string} [faster] word for a smaller one
 */
function versus(now, before, slower = "slower", faster = "quicker") {
  if (!before) return "";
  const ratio = now / before;
  if (ratio >= NOTABLE) {
    return ratio >= 1.95
      ? `, ${Math.round(ratio * 10) / 10}× ${slower} than last year`
      : `, ${Math.round((ratio - 1) * 100)}% ${slower} than last year`;
  }
  if (ratio <= 1 / NOTABLE) {
    return ratio <= 0.51
      ? `, ${Math.round((1 / ratio) * 10) / 10}× ${faster} than last year`
      : `, ${Math.round((1 - ratio) * 100)}% ${faster} than last year`;
  }
  return "";
}

/**
 * Who did what this round: the lines shown one at a time under the ending.
 * Lines with no data behind them are left out.
 * @param {import("./storage.js").Draw[]} draws this year's draw history
 * @param {import("./storage.js").Person[]} people
 * @param {number} kidsAge
 * @param {import("./storage.js").Draw[]} [lastYear] last year's draw history, for comparisons
 * @returns {string[]}
 */
export function roundStats(draws, people, kidsAge, lastYear = []) {
  const name = (/** @type {string} */ uid) => people.find((p) => p.uid === uid)?.name;
  const gifts = timed(draws).filter((g) => name(g.uid));
  if (gifts.length < 2) return [];

  const before = timed(lastYear);
  const beforeAverages = averages(before);
  const lines = [];

  // most gifts
  /** @type {Map<string, number>} */
  const counts = new Map();
  for (const { uid } of gifts) counts.set(uid, (counts.get(uid) ?? 0) + 1);
  const most = Math.max(...counts.values());
  const leaders = [...counts].filter(([, n]) => n === most).map(([uid]) => name(uid));
  if (leaders.length <= 3) {
    lines.push(
      leaders.length === 1
        ? `Most gifts: ${leaders[0]}, with ${most}`
        : `Most gifts: ${leaders.slice(0, -1).join(", ")} and ${leaders.at(-1)}, ${most} each`,
    );
  }

  // quickest and slowest on average
  const avg = averages(gifts);
  if (avg.size >= 2) {
    const sorted = [...avg].sort((a, b) => a[1] - b[1]);
    const [fastUid, fast] = sorted[0];
    const [slowUid, slow] = sorted.at(-1) ?? sorted[0];
    lines.push(
      `Quickest opener: ${name(fastUid)}, ${duration(fast)} a gift${versus(fast, beforeAverages.get(fastUid))}`,
    );
    lines.push(
      `Took their time: ${name(slowUid)}, ${duration(slow)} a gift${versus(slow, beforeAverages.get(slowUid))}`,
    );
  }

  // longest single unwrap
  const longest = gifts.reduce(
    (best, g) => (g.ms !== undefined && g.ms > (best.ms ?? 0) ? g : best),
    gifts[0],
  );
  if (longest.ms) lines.push(`Longest unwrap: ${name(longest.uid)}, ${duration(longest.ms)}`);

  // speed run: the quickest three gifts in a row
  let run = Infinity;
  for (let i = 0; i + 2 < gifts.length; i++) {
    const three = gifts.slice(i, i + 3).map((g) => g.ms);
    if (three.every((ms) => ms !== undefined)) run = Math.min(run, three.reduce((a, b) => a + b, 0));
  }
  if (run < Infinity) lines.push(`Speed run: three gifts in ${duration(run)}`);

  // early bird: turns came earliest in the draw, on average
  /** @type {Map<string, number[]>} */
  const places = new Map();
  gifts.forEach(({ uid }, i) => places.set(uid, [...(places.get(uid) ?? []), i]));
  if (places.size >= 2) {
    const [birdUid] = [...places].sort((a, b) => mean(a[1]) - mean(b[1]))[0];
    lines.push(`Early bird: ${name(birdUid)}, whose turns came earliest`);

    // most patient: waited longest for a first turn
    const firsts = [...places].map(([uid, at]) => /** @type {const} */ ([uid, at[0]]));
    const [patientUid, wait] = firsts.sort((a, b) => b[1] - a[1])[0];
    const waited = gifts[wait].at - gifts[0].at;
    if (waited > 0)
      lines.push(`Most patient: ${name(patientUid)}, ${duration(waited)} until their first gift`);
  }

  // fashionably late: skipped the most
  /** @type {Map<string, number>} */
  const skips = new Map();
  for (const d of draws)
    if (d.skipped && name(d.uid)) skips.set(d.uid, (skips.get(d.uid) ?? 0) + 1);
  if (skips.size) {
    const [lateUid, n] = [...skips].sort((a, b) => b[1] - a[1])[0];
    lines.push(`Fashionably late: ${name(lateUid)}, skipped ${n === 1 ? "once" : `${n} times`}`);
  }

  // kids vs adults
  const timedGifts = gifts.filter((g) => g.ms !== undefined);
  const kidOf = (/** @type {string} */ uid) => {
    const person = people.find((p) => p.uid === uid);
    return person ? isKid(person, kidsAge) : false;
  };
  const kids = timedGifts.filter((g) => kidOf(g.uid)).map((g) => g.ms ?? 0);
  const adults = timedGifts.filter((g) => !kidOf(g.uid)).map((g) => g.ms ?? 0);
  if (kids.length && adults.length) {
    lines.push(`Kids: ${duration(mean(kids))} a gift. Adults: ${duration(mean(adults))}`);
  }

  // the room as a whole
  if (timedGifts.length) {
    const room = mean(timedGifts.map((g) => g.ms ?? 0));
    const beforeTimed = before.filter((g) => g.ms !== undefined).map((g) => g.ms ?? 0);
    lines.push(
      `Average gift: ${duration(room)}${versus(room, beforeTimed.length ? mean(beforeTimed) : undefined)}`,
    );
  }

  const total = gifts.at(-1)?.at ?? 0;
  const span = total - gifts[0].at;
  const beforeSpan = before.length >= 2 ? (before.at(-1)?.at ?? 0) - before[0].at : undefined;
  if (span > 0) {
    lines.push(
      `${gifts.length} gifts in ${duration(span)}${versus(span, beforeSpan, "longer", "shorter")}`,
    );
  }

  return lines;
}
