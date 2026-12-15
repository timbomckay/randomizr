// Copies Lit's production ES modules from node_modules into vendor/, which is
// committed and served as-is (see the import map in index.html). Run after
// installing or bumping `lit`: npm install && npm run vendor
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
