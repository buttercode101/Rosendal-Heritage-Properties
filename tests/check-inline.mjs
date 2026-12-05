import fs from "node:fs";
import assert from "node:assert/strict";

const templates = [
  ["src/site.js", "SITE_HTML"],
  ["src/platform-ui.js", "OPERATIONS_HTML"],
  ["src/platform-ui.js", "TRIP_HTML"],
  ["src/platform-ui.js", "JOURNEY_HTML"],
  ["src/platform-ui.js", "EXPERIENCES_HTML"]
];
for (const [file, name] of templates) {
  const source = fs.readFileSync(file, "utf8");
  const startToken = "export const " + name + " = String.raw`";
  const start = source.indexOf(startToken);
  assert.notEqual(start, -1, "template " + name + " exists");
  const bodyStart = start + startToken.length;
  const end = source.indexOf("`;", bodyStart);
  assert.ok(end > bodyStart, "template " + name + " closes");
  const html = source.slice(bodyStart, end);
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(match => match[1]);
  assert.ok(scripts.length > 0, name + " contains an inline script");
  scripts.forEach((script, index) => new Function(script));
  console.log("PASS: " + name + " inline script syntax (" + scripts.length + " script(s))");
}
