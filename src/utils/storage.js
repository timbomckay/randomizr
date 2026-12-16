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
  changed();
}

/** Lets the phone remote know to send fresh state. */
const changed = () => window.dispatchEvent(new Event(ChangeEvent));
export const ChangeEvent = "randomizr:change";

const SettingsName = "randomizr:settings";

/**
 * Choices remembered on this device, separate from the people.
 * @typedef {object} Settings
 * @property {string} defaultCount the gift count last given to everyone,
 *   also used for people added after
 * @property {number} kidsAge people this age or under on the day are kids,
 *   who open all their gifts before the adults; 0 draws everyone together
 * @property {string} remoteCode the phone remote's room code; empty until
 *   the remote is first set up, after which the display opens the room
 *   whenever it loads
 */

/** @returns {Settings} */
export function getSettings() {
  /** @type {Settings} */
  const defaults = { defaultCount: "1", kidsAge: 12, remoteCode: "" };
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
  changed();
}

const HistoryName = "randomizr:history";

/**
 * One draw in the draw history. People are kept by uid, so a renamed
 * person stays the same person.
 * @typedef {object} Draw
 * @property {string} uid
 * @property {string} at when, as an ISO timestamp
 * @property {boolean} [skipped] they weren't there: their gift went back
 *   and they came up again later
 */

/** @returns {Record<string, Draw[]>} draws by year */
function getLog() {
  try {
    return JSON.parse(localStorage.getItem(HistoryName) ?? "{}");
  } catch {
    return {};
  }
}

/**
 * @param {string} year
 * @param {Draw[]} draws
 */
function setYear(year, draws) {
  localStorage.setItem(HistoryName, JSON.stringify({ ...getLog(), [year]: draws }));
}

const thisYear = () => String(new Date().getFullYear());

/**
 * The draw history for a year, oldest first.
 * @param {string} [year]
 * @returns {Draw[]}
 */
export function getHistory(year = thisYear()) {
  return getLog()[year] ?? [];
}

/** @param {string} uid */
export function logDraw(uid) {
  setYear(thisYear(), [...getHistory(), { uid, at: new Date().toISOString() }]);
}

/** Marks the latest draw as skipped. */
export function logSkip() {
  const draws = getHistory();
  const last = draws.at(-1);
  if (last) setYear(thisYear(), [...draws.slice(0, -1), { ...last, skipped: true }]);
}

/** @param {string} [year] */
export function clearHistory(year = thisYear()) {
  setYear(year, []);
}
