// End-to-end tests: serves Instagram-shaped fixture pages at real
// https://www.instagram.com URLs and injects the extension exactly like
// Safari does (core.js + content.js at document_start).
//
// Run: node scripts/build.mjs && node test/run-tests.mjs
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const fixture = (n) => readFileSync(join(root, 'test/fixtures', n + '.html'), 'utf8');
const coreJs = readFileSync(join(root, 'extension/core.js'), 'utf8');
const contentJs = readFileSync(join(root, 'extension/content.js'), 'utf8');
const userJs = readFileSync(join(root, 'userscript/isya-reels-blocker.user.js'), 'utf8');

const IG = 'https://www.instagram.com';

function fixtureFor(path) {
  if (/^\/(?:[\w.]+\/)?reels?(?:\/|$)/.test(path)) return 'reels';
  if (path === '/') return 'feed';
  if (path.startsWith('/explore')) return 'explore';
  if (path.startsWith('/direct')) return 'direct';
  if (path.startsWith('/stories')) return 'stories';
  return 'profile';
}

// Minimal WebExtension storage stub with onChanged, persisted per tab.
const browserStub = `
(() => {
  const KEY = '__isya_store';
  const read = () => JSON.parse(sessionStorage.getItem(KEY) || '{}');
  const listeners = [];
  window.browser = { storage: {
    local: {
      get: async () => read(),
      set: async (obj) => {
        const old = read(); const changes = {};
        for (const k in obj) changes[k] = { oldValue: old[k], newValue: obj[k] };
        sessionStorage.setItem(KEY, JSON.stringify({ ...old, ...obj }));
        listeners.forEach((fn) => fn(changes, 'local'));
      }
    },
    onChanged: { addListener: (fn) => listeners.push(fn) }
  }};
})();`;

let passed = 0, failed = 0;
const results = [];
function check(name, cond, detail = '') {
  if (cond) { passed++; results.push('  PASS ' + name); }
  else { failed++; results.push('  FAIL ' + name + (detail ? '  (' + detail + ')' : '')); }
}

async function newPage(browser, mode = 'extension') {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.route(IG + '/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    route.fulfill({ status: 200, contentType: 'text/html', body: fixture(fixtureFor(path)) });
  });
  if (mode === 'extension') {
    await ctx.addInitScript(browserStub);
    await ctx.addInitScript(coreJs + '\n' + contentJs);
  } else if (mode === 'userscript') {
    await ctx.addInitScript(userJs);
  }
  const page = await ctx.newPage();
  return { ctx, page };
}

const visible = (page, sel) => page.$eval(sel, (el) => {
  const r = el.getBoundingClientRect();
  const s = getComputedStyle(el);
  return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
}).catch(() => false);
const contentHidden = (page, sel) => page.$eval(sel + ' > *', (el) => getComputedStyle(el).visibility === 'hidden');
const pathOf = (page) => new URL(page.url()).pathname;
const settle = (page, ms = 250) => page.waitForTimeout(ms);

async function run() {
  const browser = await chromium.launch();

  // ------------------------------------------------------------ home feed
  results.push('Home feed');
  {
    const { ctx, page } = await newPage(browser);
    await page.goto(IG + '/');
    await settle(page);
    check('Reels tab removed from nav', !(await visible(page, '#nav-reels')));
    check('Home, Explore, Profile, DMs nav intact',
      (await visible(page, '#nav-home')) && (await visible(page, '#nav-explore')) &&
      (await visible(page, '#nav-profile')) && (await visible(page, '#nav-dm')));
    check('Stories tray intact', await visible(page, '#story-1'));
    check('Photo posts intact', (await visible(page, '#post-photo')) && (await visible(page, '#post-photo-2')));
    check('Like button usable', await visible(page, '#like-photo'));
    check('Reel post (/reel/) removed', !(await visible(page, '#post-reel')));
    check('Reel post (/user/reel/) removed', !(await visible(page, '#post-reel-userurl')));
    check('Strict: /p/ video post removed', !(await visible(page, '#post-video-p')));
    check('"Suggested reels" carousel removed', !(await visible(page, '#suggested-reels')));
    check('Hidden reel video silenced', await page.$eval('#reel-video', (v) => !v.hasAttribute('autoplay')));
    await page.waitForSelector('#post-reel-late', { state: 'attached' });
    check('Dynamically loaded Reel hidden on insert', !(await visible(page, '#post-reel-late')));
    check('Dynamically loaded photo shown', await visible(page, '#post-photo-late'));

    // Click interception: dispatch a real click on a reel permalink.
    await page.evaluate(() => document.querySelector('#suggested-reels a').click());
    await settle(page);
    check('Click on Reel link cancelled', pathOf(page) === '/', pathOf(page));

    // SPA navigation to a Reel (pushState) gets reverted.
    await page.goto(IG + '/explore/');
    await page.goto(IG + '/');
    await settle(page);
    await page.evaluate(() => window.spaGoToReel());
    await page.waitForFunction(() => location.pathname === '/', null, { timeout: 3000 }).catch(() => {});
    check('In-page navigation to Reel reverted', pathOf(page) === '/', pathOf(page));

    // Toggle OFF: everything comes back instantly, no reload.
    await page.evaluate(() => browser.storage.local.set({ enabled: false }));
    await settle(page, 100);
    check('OFF: Reels tab visible', await visible(page, '#nav-reels'));
    check('OFF: Reel post visible', await visible(page, '#post-reel'));
    check('OFF: video post visible', await visible(page, '#post-video-p'));
    // Toggle ON again.
    await page.evaluate(() => browser.storage.local.set({ enabled: true }));
    await settle(page, 100);
    check('ON again: Reel post hidden', !(await visible(page, '#post-reel')));

    // Strict OFF keeps /reel/ blocking but shows /p/ videos.
    await page.evaluate(() => browser.storage.local.set({ strict: false }));
    await settle(page, 100);
    check('Strict OFF: /p/ video post visible', await visible(page, '#post-video-p'));
    check('Strict OFF: Reel post still hidden', !(await visible(page, '#post-reel')));
    await ctx.close();
  }

  // ------------------------------------------------------------ Explore
  results.push('Explore / search');
  {
    const { ctx, page } = await newPage(browser);
    await page.goto(IG + '/explore/');
    await settle(page);
    check('Search box intact', await visible(page, '#search'));
    check('Photo tiles intact', (await visible(page, '#tile-photo')) && (await visible(page, '#tile-photo-2')));
    check('Reel tile blanked', await contentHidden(page, '#tile-reel'));
    check('Reel tile not tappable', await page.$eval('#tile-reel', (a) => getComputedStyle(a).pointerEvents === 'none'));
    check('Strict: /p/ clip tile blanked', await contentHidden(page, '#tile-video-p'));
    check('Photo tile content visible', !(await contentHidden(page, '#tile-photo')));
    await ctx.close();
  }

  // ------------------------------------------------------------ Profile
  results.push('Profile');
  {
    const { ctx, page } = await newPage(browser);
    await page.goto(IG + '/alice/');
    await settle(page);
    check('Posts and Tagged tabs intact', (await visible(page, '#tab-posts')) && (await visible(page, '#tab-tagged')));
    check('Reels tab removed', !(await visible(page, '#tab-reels')));
    check('Followers/following/follow intact',
      (await visible(page, '#followers')) && (await visible(page, '#following')) && (await visible(page, '#follow')));
    check('Reel grid tile blanked', await contentHidden(page, '#g-reel'));
    check('Photo grid tiles intact', !(await contentHidden(page, '#g-photo')) && !(await contentHidden(page, '#g-photo-2')));
    await ctx.close();
  }

  // ------------------------------------------------------------ DMs
  results.push('Direct messages');
  {
    const { ctx, page } = await newPage(browser);
    await page.goto(IG + '/direct/t/123/');
    await settle(page);
    check('Text messages intact', await visible(page, '#msg-text'));
    check('Composer and send intact', (await visible(page, '#composer')) && (await visible(page, '#send')));
    check('Shared post intact', !(await contentHidden(page, '#shared-post')));
    check('Shared Reel preview hidden', await contentHidden(page, '#shared-reel'));
    const placeholder = await page.$eval('#shared-reel', (a) => getComputedStyle(a, '::after').content);
    check('Shared Reel shows "Reel hidden" placeholder', placeholder.includes('Reel hidden'), placeholder);
    await page.evaluate(() => document.querySelector('#shared-reel').click());
    await settle(page);
    check('Tapping shared Reel does not open it', pathOf(page) === '/direct/t/123/', pathOf(page));
    await ctx.close();
  }

  // ------------------------------------------------------------ Stories
  results.push('Stories');
  {
    const { ctx, page } = await newPage(browser);
    await page.goto(IG + '/stories/alice/111/');
    await settle(page);
    check('Story viewer visible', await visible(page, '#story-viewer'));
    check('Story video untouched', await page.$eval('#story-video', (v) => v.hasAttribute('autoplay')));
    await ctx.close();
  }

  // ------------------------------------------------------------ Direct Reel URLs
  results.push('Opening Reel URLs directly');
  for (const [from, to] of [['/reels/', '/'], ['/reel/ABC123/', '/'], ['/alice/reels/', '/alice/'], ['/alice/reel/ABC123/', '/alice/']]) {
    const { ctx, page } = await newPage(browser);
    await page.goto(IG + from);
    await page.waitForFunction((t) => location.pathname === t, to, { timeout: 3000 }).catch(() => {});
    check(`${from} redirects to ${to}`, pathOf(page) === to, pathOf(page));
    await ctx.close();
  }

  // ------------------------------------------------------------ OFF means fully normal
  results.push('Disabled = untouched Instagram');
  {
    const { ctx, page } = await newPage(browser);
    await page.goto(IG + '/explore/');
    await page.evaluate(() => browser.storage.local.set({ enabled: false }));
    await page.goto(IG + '/reel/ABC123/');
    await settle(page, 400);
    check('OFF: Reel URL opens normally', pathOf(page) === '/reel/ABC123/', pathOf(page));
    check('OFF: Reel viewer visible', await visible(page, '#reels-viewer'));
    await ctx.close();
  }

  // ------------------------------------------------------------ Userscript build
  results.push('Userscript build');
  {
    const { ctx, page } = await newPage(browser, 'userscript');
    await page.goto(IG + '/');
    await settle(page);
    check('Userscript: Reel post removed', !(await visible(page, '#post-reel')));
    check('Userscript: photo post intact', await visible(page, '#post-photo'));
    check('Userscript: Reels tab removed', !(await visible(page, '#nav-reels')));
    await page.goto(IG + '/reels/');
    await page.waitForFunction(() => location.pathname === '/', null, { timeout: 3000 }).catch(() => {});
    check('Userscript: /reels/ redirects home', pathOf(page) === '/', pathOf(page));
    await ctx.close();
  }

  // ------------------------------------------------------------ Unit checks
  results.push('URL classification');
  {
    const g = {}; new Function('globalThis', coreJs)(g); const R = g.ISYAReels;
    const yes = ['/reel/ABC/', '/reels/', '/reels/ABC/', '/bob/reel/ABC/', '/bob/reels/', 'https://www.instagram.com/reel/ABC/'];
    const no = ['/p/ABC/', '/reelsfan/', '/bob/', '/explore/', '/direct/inbox/', '/stories/bob/1/', '/bob/tagged/', '/reelz/'];
    check('Reel URLs detected', yes.every(R.isReelHref), yes.filter((h) => !R.isReelHref(h)).join(','));
    check('Non-Reel URLs ignored', no.every((h) => !R.isReelHref(h)), no.filter(R.isReelHref).join(','));
    check('/reelsfan/ profile not treated as Reels route', R.classifyRoute('/reelsfan/') === 'other');
  }

  await browser.close();
  console.log(results.join('\n'));
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}

run().catch((e) => { console.error(e); process.exit(1); });
