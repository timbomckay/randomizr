/**
 * Fisher-Yates shuffle, in place - https://bost.ocks.org/mike/shuffle/
 * @template T
 * @param {T[]} array
 * @returns {T[]}
 */
export default function shuffle(array) {
  let m = array.length;

  // While there remain elements to shuffle…
  while (m) {
    // Pick a remaining element…
    const i = Math.floor(Math.random() * m--);
    // And swap it with the current element.
    [array[m], array[i]] = [array[i], array[m]];
  }

  return array;
}
