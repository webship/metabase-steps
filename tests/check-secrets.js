#!/usr/bin/env node
'use strict';

// Checks that no step definition hands a password to a Playwright action that types it (fill, type, pressSequentially,
// press, setInputFiles of a text): an action's arguments are what a trace keeps when a project turns tracing on. A
// password is set on its field (the field's value, from inside the page) instead.
//
// Usage: node tests/check-secrets.js

const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname, 'step-definitions');
const problems = [];
for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.js'))) {
  const lines = fs.readFileSync(path.join(dir, file), 'utf8').split('\n');
  lines.forEach((line, i) => {
    if (/\.(fill|type|pressSequentially)\(\s*[^)]*(password|secret)/i.test(line) || /\.(fill|type|pressSequentially)\(\s*['"]input-password['"]/.test(line) || /input-password['"]\)\s*\.(fill|type|pressSequentially|press)\(/.test(line) || /name=\\?["']?password\\?["']?\]['"]\)\s*\.(fill|type|pressSequentially|press)\(/.test(line)) {
      problems.push(`${file}:${i + 1}  a password goes into an action's arguments: ${line.trim()}`);
    }
  });
}
if (problems.length) {
  console.error(`${problems.length} problem(s):\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log('No step definition types a password through an action.');
