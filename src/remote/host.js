import { loadPeer, PREFIX } from "./peer.js";

/** @typedef {import("./peer.js").Command} Command */
/** @typedef {import("./peer.js").State} State */
/** @typedef {"off" | "connecting" | "ready" | "offline"} Status */

export const HEARTBEAT = 4000;

/**
 * The display's side of the phone remote: it holds the room, takes
 * commands from any number of phones, and sends them all the state. If the
 * connection service is down the display carries on without it; the draw
 * never depends on it (ADR 0002).
 *
 * Fires `command` (detail: Command) and `status` events.
 */
export class RemoteHost extends EventTarget {
  constructor() {
    super();
    /** @type {Status} */
    this.status = "off";
    /** @type {Set<import("peerjs").DataConnection>} */
    this.phones = new Set();
    /** @type {import("peerjs").Peer | undefined} */
    this.peer = undefined;
    /** @type {State | undefined} */
    this.state = undefined;
    this.code = "";
    this.retry = 0;
    // resent every few seconds as a heartbeat: a phone that hears nothing
    // knows the display has gone (a closed tab doesn't always say goodbye)
    setInterval(() => this.state && this.send(this.state), HEARTBEAT);
  }

  /** @param {string} code */
  async start(code) {
    this.stop();
    this.code = code;
    this.setStatus("connecting");

    let Peer;
    try {
      Peer = await loadPeer();
    } catch {
      this.setStatus("offline");
      return;
    }
    if (this.code !== code) return;

    const peer = new Peer(PREFIX + code);
    this.peer = peer;

    peer.on("open", () => {
      this.retry = 0;
      this.setStatus("ready");
    });

    peer.on("connection", (conn) => {
      conn.on("open", () => {
        this.phones.add(conn);
        this.setStatus("ready");
        if (this.state) conn.send(this.state);
      });
      conn.on("data", (data) => {
        this.dispatchEvent(new CustomEvent("command", { detail: /** @type {Command} */ (data) }));
      });
      const drop = () => {
        this.phones.delete(conn);
        this.setStatus(this.status);
      };
      conn.on("close", drop);
      conn.on("error", drop);
    });

    // lost the connection service: reconnect, keeping the room
    peer.on("disconnected", () => {
      if (this.peer !== peer || peer.destroyed) return;
      this.setStatus("connecting");
      setTimeout(() => this.peer === peer && !peer.destroyed && peer.reconnect(), 2000);
    });

    peer.on("error", (err) => {
      if (this.peer !== peer) return;
      // the room is still held by a display that just reloaded, or the
      // service is unreachable: try again, backing off
      if (["unavailable-id", "network", "server-error", "socket-error", "socket-closed"].includes(err.type)) {
        this.setStatus("offline");
        const wait = Math.min(30000, 2000 * 2 ** this.retry++);
        setTimeout(() => this.peer === peer && this.start(code), wait);
      }
    });
  }

  stop() {
    this.peer?.destroy();
    this.peer = undefined;
    this.phones.clear();
    this.setStatus("off");
  }

  /** @param {State} state */
  send(state) {
    this.state = state;
    for (const conn of this.phones) if (conn.open) conn.send(state);
  }

  /** @param {Status} status */
  setStatus(status) {
    this.status = status;
    this.dispatchEvent(new Event("status"));
  }
}
