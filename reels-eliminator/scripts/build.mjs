// Builds the two deliverables from src/core.js:
//   extension/core.js                       (Safari Web Extension)
//   userscript/isya-reels-blocker.user.js   (Userscripts app, no Mac needed)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const core = readFileSync(join(root, 'src/core.js'), 'utf8');
const { version } = JSON.parse(readFileSync(join(root, 'extension/manifest.json'), 'utf8'));

const banner = '/* GENERATED from src/core.js by scripts/build.mjs. Do not edit. */\n';
writeFileSync(join(root, 'extension/core.js'), banner + core);

const userscript = `// ==UserScript==
// @name         ISYA Reels Blocker
// @description  Removes Instagram Reels from instagram.com. Keeps DMs, posts, Stories, profiles and search.
// @version      ${version}
// @match        *://instagram.com/*
// @match        *://*.instagram.com/*
// @run-at       document-start
// @inject-into  content
// @noframes
// ==/UserScript==
${banner}
// Settings. ON/OFF is the switch next to this script in the Userscripts popup.
const ISYA_SETTINGS = { enabled: true, strict: true };

${core}

ISYAReels.create(document, window).start(ISYA_SETTINGS);
`;
mkdirSync(join(root, 'userscript'), { recursive: true });
writeFileSync(join(root, 'userscript/isya-reels-blocker.user.js'), userscript);
console.log('built extension/core.js and userscript/isya-reels-blocker.user.js (v' + version + ')');
