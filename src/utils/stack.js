import shuffle from "./shuffle.js";
import { getStorage, getSettings } from "./storage.js";
import { groupsOf } from "./groups.js";

/**
 * The draw order is dealt into bowls, one per *typical* gift count (the
 * median, so one big pile of gifts doesn't skew it):
 *
 * - Everyone with a gift is in the first bowl, so everyone goes once before
 *   anyone goes twice.
 * - A person with fewer gifts than there are bowls is spread evenly across
 *   them (always including the first), so nobody waits until the end.
 * - A person with more gifts than bowls gets several entries per bowl,
 *   spaced apart inside it.
 * - Each bowl is ordered so nobody comes up twice in a row, including where
 *   one bowl hands over to the next, whenever the bowl allows it.
 *
 * Back-to-back draws can still happen when they're unavoidable, such as when
 * one person has most of the gifts left. The reveal makes each one visible.
 */

/** @param {number[]} values */
function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length / 2;
  return sorted.length % 2 ? sorted[Math.floor(mid)] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Which bowls a person's gifts go in: how many entries in each bowl.
 * @param {number} count
 * @param {number[]} sizes how many entries each bowl already holds
 */
function spread(count, sizes) {
  const bowls = sizes.length;
  const perBowl = Array(bowls).fill(Math.floor(count / bowls));
  const extra = count % bowls;

  if (count < bowls) {
    // evenly spaced, starting with the first bowl
    for (let k = 0; k < extra; k++) perBowl[Math.floor((k * bowls) / extra)] += 1;
  } else {
    // leftovers go to the fullest bowls, where there are the most other
    // people to keep their entries apart
    const fullest = shuffle([...sizes.keys()]).sort((a, b) => sizes[b] - sizes[a]);
    for (const b of fullest.slice(0, extra)) perBowl[b] += 1;
  }

  return perBowl;
}

/**
 * Can these entries be laid out with no two of the same person side by
 * side, given who was drawn just before? Only if nobody holds more than half
 * of them, and the person just drawn can't take the first spot either.
 * @param {Map<string, number>} left uid → entries still to place
 * @param {number} total
 * @param {string | undefined} last
 */
function canAvoidRepeats(left, total, last) {
  for (const [uid, n] of left) {
    if (n > (uid === last ? Math.floor(total / 2) : Math.ceil(total / 2))) return false;
  }
  return true;
}

/**
 * Orders one bowl. A person with several entries has them spread through it
 * rather than bunched: each entry gets a slot in its own evenly spaced band,
 * jittered. The bowl is then taken in slot order, except that a pick is
 * skipped if it would repeat the previous draw, or leave the rest of the bowl
 * unable to avoid a repeat, whenever some other pick doesn't.
 * @param {Map<string, number>} entries uid → entries in this bowl
 * @param {string | undefined} before the last uid of the previous bowl
 */
function orderBowl(entries, before) {
  /** @type {{ uid: string, key: number }[]} */
  const slots = [];
  for (const [uid, n] of entries) {
    const phase = Math.random();
    for (let j = 0; j < n; j++) slots.push({ uid, key: (j + phase) / n + Math.random() * 1e-6 });
  }
  slots.sort((a, b) => a.key - b.key);

  const left = new Map(entries);
  /** @type {string[]} */
  const bowl = [];
  let last = before;

  while (slots.length) {
    const total = slots.length - 1;
    const fits = (/** @type {{ uid: string }} */ slot) => {
      if (slot.uid === last) return false;
      left.set(slot.uid, (left.get(slot.uid) ?? 0) - 1);
      const ok = canAvoidRepeats(left, total, slot.uid);
      left.set(slot.uid, (left.get(slot.uid) ?? 0) + 1);
      return ok;
    };

    // best: the next slot that avoids a repeat now and later. If repeats
    // can't all be avoided, place whoever has the most entries left (as long
    // as they weren't just drawn), which keeps the unavoidable repeats to as
    // few and as short as possible. Failing that, the next slot.
    let pick = slots.findIndex(fits);
    if (pick < 0) {
      let most = 0;
      slots.forEach((slot, i) => {
        const n = left.get(slot.uid) ?? 0;
        if (slot.uid !== last && n > most) [most, pick] = [n, i];
      });
    }
    if (pick < 0) pick = 0;

    const [{ uid }] = slots.splice(pick, 1);
    left.set(uid, (left.get(uid) ?? 0) - 1);
    bowl.push(uid);
    last = uid;
  }

  return bowl;
}

/**
 * @param {import("./storage.js").Person[]} people
 * @param {string} [last] uid drawn just before, kept off the first spot when possible
 * @returns {string[]} uids in draw order
 */
export function drawOrder(people, last) {
  const players = people
    .map((p) => ({ uid: p.uid, count: Math.max(0, parseInt(p.count) || 0) }))
    .filter((p) => p.count > 0);

  if (players.length === 0) return [];

  const bowls = Math.max(1, Math.round(median(players.map((p) => p.count))));

  /** @type {Map<string, number>[]} */
  const contents = Array.from({ length: bowls }, () => new Map());
  const sizes = Array(bowls).fill(0);

  // lightest first, so the heaviest know where everyone else went
  for (const { uid, count } of shuffle(players).sort((a, b) => a.count - b.count)) {
    spread(count, sizes).forEach((n, b) => {
      if (!n) return;
      contents[b].set(uid, n);
      sizes[b] += n;
    });
  }

  /** @type {string[]} */
  const order = [];
  for (const entries of contents) {
    order.push(...orderBowl(entries, order.at(-1) ?? last));
  }

  return order;
}

/**
 * Yields person uids in draw order, from the gift counts saved right now.
 * Kids draw all their gifts, then the adults;
 * each group is dealt into its own bowls.
 * @param {string} [last] uid drawn just before, for a re-deal mid-game
 * @returns {Generator<string, void>}
 */
export function* stackGenerator(last) {
  for (const group of groupsOf(getStorage(), getSettings().kidsAge)) {
    yield* drawOrder(group, last);
    last = undefined;
  }
}
