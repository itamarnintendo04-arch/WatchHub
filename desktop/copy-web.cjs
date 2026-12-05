// Copies the built web app (../dist) into ./web – cross-platform (used by npm scripts).
const fs = require('fs');
const path = require('path');
const src = path.join(__dirname, '..', 'dist');
const dst = path.join(__dirname, 'web');
if (!fs.existsSync(src)) throw new Error('Build the web app first: npm run build (in the repo root)');
fs.rmSync(dst, { recursive: true, force: true });
fs.cpSync(src, dst, { recursive: true });
console.log('copied', src, '->', dst);
