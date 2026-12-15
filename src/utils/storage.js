const StorageName = "randomizr";

/**
 * @typedef {object} Person
 * @property {string} uid
 * @property {string} name
 * @property {string} count gift count, kept as the string the number input gives
 * @property {string} [birthday] YYYY-MM-DD; decides who is a kid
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

const SettingsName = "randomizr:settings";

/**
 * Choices remembered on this device, separate from the people.
 * @typedef {object} Settings
 * @property {string} defaultCount the gift count last given to everyone,
 *   also used for people added after
 * @property {boolean} kidsFirst kids open all their gifts before everyone
 *   else; off means everyone draws together
 */

/** @returns {Settings} */
export function getSettings() {
  /** @type {Settings} */
  const defaults = { defaultCount: "1", kidsFirst: true };
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem(SettingsName) ?? "{}") };
  } catch {
    return defaults;
  }
}

/** @param {Partial<Settings>} changes */
export function updateSettings(changes) {
  localStorage.setItem(SettingsName, JSON.stringify({ ...getSettings(), ...changes }));
}
