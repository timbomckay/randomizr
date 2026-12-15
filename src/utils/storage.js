const StorageName = "randomizr";

/**
 * @typedef {object} Person
 * @property {string} uid
 * @property {string} name
 * @property {string} count gift count, kept as the string the number input gives
 */

/** @returns {Person[]} */
export function getStorage() {
  const item = localStorage.getItem(StorageName);

  if (item != null) {
    return JSON.parse(item);
  }

  return [];
}

/** @param {Person[]} data */
export function updateStorage(data) {
  localStorage.setItem(StorageName, JSON.stringify(data));
}
