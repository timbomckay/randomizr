import shuffle from "./shuffle.js";
import { getStorage } from "./storage.js";

/** @param {number[]} arr */
function calculateAverage(arr) {
  if (arr.length === 0) return 0;

  const sum = arr.reduce((acc, curr) => acc + curr, 0);
  return Math.floor(sum / arr.length);
}

/**
 * Yields person uids in draw order. Gifts are dealt into bowls (one per
 * average gift count) so a person's gifts are spread through the order.
 * @returns {Generator<string, void>}
 */
export function* stackGenerator() {
  const data = getStorage();

  // get average number of items, but always keep at least one bowl: once most
  // profiles are drawn down the average rounds to 0, and `index % 0` is NaN,
  // which makes `bowls[NaN]` undefined. A malformed count parses to NaN, which
  // would poison the average and make Array(NaN) throw, so coerce those to 0.
  const counts = data.map((x) => parseInt(x.count) || 0);
  const avg = Math.max(1, calculateAverage(counts));

  /** @type {string[][]} */
  const bowls = Array.from({ length: avg }, () => []);

  let index = 0;

  // shuffle profiles to randomize iteration
  shuffle(data).forEach(({ count, uid }) => {
    for (let i = 0; i < parseInt(count); i += 1) {
      bowls[index++ % avg].push(uid);
    }
  });

  // shuffle each bowl, then flatten
  yield* bowls.flatMap((bowl) => shuffle(bowl));
}
