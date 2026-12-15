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
 * @property {number} kidsAge people this age or under on the day are kids,
 *   who open all their gifts before the adults; 0 draws everyone together
 */

/** @returns {Settings} */
export function getSettings() {
  /** @type {Settings} */
  const defaults = { defaultCount: "1", kidsAge: 12 };
  try {
    const { kidsFirst, ...saved } = JSON.parse(localStorage.getItem(SettingsName) ?? "{}");
    // the earlier on/off switch: off became an age of 0
    if (kidsFirst === false && saved.kidsAge === undefined) saved.kidsAge = 0;
    return { ...defaults, ...saved };
  } catch {
    return defaults;
  }
}

/** @param {Partial<Settings>} changes */
export function updateSettings(changes) {
  localStorage.setItem(SettingsName, JSON.stringify({ ...getSettings(), ...changes }));
}
