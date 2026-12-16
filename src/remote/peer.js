/**
 * What the display and the phone remote share: loading PeerJS, the room
 * code, and the messages they send each other. See ADR 0003.
 */

/** Every room's peer id starts with this, so ours don't clash with other PeerJS apps. */
export const PREFIX = "randomizr-";

/** Letters only, without the ones easily misread (I, L, O). */
const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ";

export function newRoomCode() {
  return Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join("");
}

/** @param {string} code */
export function cleanCode(code) {
  return code.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
}

/**
 * Phone → display.
 * @typedef {{ type: "draw" } | { type: "skip" } | { type: "present" } | { type: "back" }
 *   | { type: "count", uid: string, count: string }} Command
 */

/**
 * Display → phone, after every change.
 * @typedef {object} State
 * @property {"state"} type
 * @property {boolean} presenting
 * @property {string} [current] name of the person on screen
 * @property {number} drawn
 * @property {number} total
 * @property {{ uid: string, name: string, count: string, kid: boolean }[]} people oldest first
 */

/** @type {Promise<typeof import("peerjs").Peer> | undefined} */
let loading;

/**
 * PeerJS's browser build, loaded the first time it's needed. It's a classic
 * script that sets window.Peer, not an ES module.
 * @returns {Promise<typeof import("peerjs").Peer>}
 */
export function loadPeer() {
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = new URL("../../vendor/peerjs/peerjs.min.js", import.meta.url).href;
    script.onload = () => resolve(/** @type {any} */ (window).Peer);
    script.onerror = () => {
      loading = undefined;
      reject(new Error("Couldn't load PeerJS"));
    };
    document.head.append(script);
  });
  return loading;
}
