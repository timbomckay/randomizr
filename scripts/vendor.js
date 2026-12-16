// Copies the browser builds of our dependencies from node_modules into
// vendor/, which is committed and served as-is (see the import maps in
// index.html and remote.html). Run after installing or bumping any of them:
// npm install && npm run vendor
import { cpSync, rmSync } from "node:fs";

const packages = ["lit", "lit-html", "lit-element", "@lit/reactive-element"];
const skip = /\/(development|node|decorators)(\/|$)|\.d\.ts|\.map$|\/decorators\.js$/;

rmSync("vendor", { recursive: true, force: true });

for (const name of packages) {
  cpSync(`node_modules/${name}`, `vendor/${name}`, {
    recursive: true,
    filter: (src) => !skip.test(src),
  });
}

// PeerJS for the phone remote: its one-file browser build, which sets
// window.Peer. Loaded with a <script> only when pairing starts.
// lean-qr draws the pairing QR code; it's a single ES module.
for (const [from, to] of [
  ["peerjs/dist/peerjs.min.js", "peerjs/peerjs.min.js"],
  ["peerjs/LICENSE", "peerjs/LICENSE"],
  ["lean-qr/index.mjs", "lean-qr/index.js"],
  ["lean-qr/LICENSE", "lean-qr/LICENSE"],
]) {
  cpSync(`node_modules/${from}`, `vendor/${to}`);
}
