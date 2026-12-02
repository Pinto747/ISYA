// ==UserScript==
// @name         ISYA Reels Blocker
// @description  Removes Instagram Reels from instagram.com. Keeps DMs, posts, Stories, profiles and search.
// @version      1.0.0
// @match        *://instagram.com/*
// @match        *://*.instagram.com/*
// @run-at       document-start
// @inject-into  content
// @noframes
// ==/UserScript==
/* GENERATED from src/core.js by scripts/build.mjs. Do not edit. */

// Settings. ON/OFF is the switch next to this script in the Userscripts popup.
const ISYA_SETTINGS = { enabled: true, strict: true };

/*
 * ISYA Reels Eliminator: shared filter core.
 *
 * Runs inside instagram.com at document_start. Used by both the Safari Web
 * Extension (extension/content.js) and the userscript build.
 *
 * Detection is URL-based on purpose: Instagram obfuscates class names and
 * localises labels, but Reel URLs (/reel/<code>, /<user>/reel/<code>,
 * /reels/, /<user>/reels/) are stable public permalinks.
 */
(function (root) {
  'use strict';

  if (root.ISYAReels) return; // already loaded

  // ---------------------------------------------------------------- constants

  var ATTR_ON = 'data-isya';            // "on" when filtering is active
  var ATTR_STRICT = 'data-isya-strict'; // present when strict mode is active
  var ATTR_ROUTE = 'data-isya-route';   // feed | explore | direct | stories | reels | other
  var ATTR_HIDDEN = 'data-isya-hidden'; // set by JS on containers to hide
  var STYLE_ID = 'isya-reels-style';

  // A single Reel permalink: /reel/CODE or /username/reel/CODE (absolute or relative)
  var REEL_ITEM_RE = /(?:^|instagram\.com)\/(?:[A-Za-z0-9._]+\/)?reels?\/[A-Za-z0-9_-]+/;
  // The Reels tab / Reels feed: /reels/ or /username/reels/
  var REELS_TAB_RE = /(?:^|instagram\.com)\/(?:[A-Za-z0-9._]+\/)?reels\/?(?:[?#]|$)/;
  // Page routes that are Reels viewers
  var REEL_ROUTE_RE = /^\/(?:([A-Za-z0-9._]+)\/)?reels?(?:\/|$)/;

  var SEL_REEL_LINK = 'a[href*="/reel/"], a[href*="/reels/"]';
  // Grid tiles that are videos even when they use a /p/ permalink (strict mode).
  var SEL_CLIP_ICON = 'svg[aria-label="Clip"], svg[aria-label="Reel"], svg[aria-label="Reels"], svg[aria-label="Video"]';

  // ---------------------------------------------------------------- CSS layer
  // Everything is gated on html[data-isya="on"] so the toggle is instant.

  var ON = 'html[' + ATTR_ON + '="on"]';
  var STRICT = ON + '[' + ATTR_STRICT + ']';

  var CSS = [
    // 1. Reels tab in the main nav and the Reels tab on profile pages.
    ON + ' a[href="/reels/"],',
    ON + ' a[href$="/reels/"],',
    ON + ' a[href*="instagram.com/reels/"] { display: none !important; }',

    // 2. Feed posts that are Reels: remove the whole post.
    ON + ' article:has(a[href*="/reel/"]),',
    ON + ' article:has(a[href*="/reels/"]) { display: none !important; }',

    // 3. Any remaining Reel tile (Explore, search, profile grid, carousels):
    //    blank it and make it untappable. Keeps grid layouts intact.
    ON + ' a[href*="/reel/"] { pointer-events: none !important; cursor: default !important;' +
      ' background: rgba(128,128,128,0.12) !important; }',
    ON + ' a[href*="/reel/"] * { visibility: hidden !important; }',

    // 4. DMs: show a placeholder so the conversation still reads correctly.
    ON + '[' + ATTR_ROUTE + '="direct"] a[href*="/reel/"] { display: inline-flex !important;' +
      ' align-items: center; justify-content: center; min-width: 120px; min-height: 48px;' +
      ' border-radius: 12px; }',
    ON + '[' + ATTR_ROUTE + '="direct"] a[href*="/reel/"]::after { content: "Reel hidden";' +
      ' visibility: visible !important; font: 13px -apple-system, system-ui, sans-serif;' +
      ' color: rgba(128,128,128,0.9); }',

    // 5. Containers flagged by the DOM watcher (e.g. "Suggested reels").
    ON + ' [' + ATTR_HIDDEN + '] { display: none !important; }',

    // 6. Route guard: blank the page instantly while redirecting away.
    ON + '[' + ATTR_ROUTE + '="reels"] body { visibility: hidden !important; }',
    ON + '[' + ATTR_ROUTE + '="reels"] { background: #fff !important; }',

    // 7. Strict mode: every feed video is a Reel since 2022. Feed only;
    //    Stories and DMs are never affected.
    STRICT + '[' + ATTR_ROUTE + '="feed"] article:has(video) { display: none !important; }',
    STRICT + ' a[href*="/p/"]:has(' + SEL_CLIP_ICON + ')' +
      ' { pointer-events: none !important; background: rgba(128,128,128,0.12) !important; }',
    STRICT + ' a[href*="/p/"]:has(' + SEL_CLIP_ICON + ') * { visibility: hidden !important; }',

    '@media (prefers-color-scheme: dark) { ' + ON + '[' + ATTR_ROUTE + '="reels"] { background: #000 !important; } }'
  ].join('\n');

  // ---------------------------------------------------------------- helpers

  function isReelHref(href) {
    if (!href) return false;
    return REEL_ITEM_RE.test(href) || REELS_TAB_RE.test(href);
  }

  function classifyRoute(pathname) {
    if (REEL_ROUTE_RE.test(pathname)) return 'reels';
    if (pathname === '/' || pathname === '') return 'feed';
    if (/^\/direct(?:\/|$)/.test(pathname)) return 'direct';
    if (/^\/stories(?:\/|$)/.test(pathname)) return 'stories';
    if (/^\/explore(?:\/|$)/.test(pathname)) return 'explore';
    return 'other';
  }

  // Where to send the user when they land on a Reels URL.
  function fallbackFor(pathname) {
    var m = REEL_ROUTE_RE.exec(pathname);
    var user = m && m[1];
    if (user && user !== 'reel' && user !== 'reels') return '/' + user + '/';
    return '/';
  }

  function injectStyle(doc) {
    if (doc.getElementById(STYLE_ID)) return;
    var style = doc.createElement('style');
    style.id = STYLE_ID;
    style.textContent = CSS;
    // At document_start <head> may not exist yet; <html> always does.
    (doc.head || doc.documentElement).appendChild(style);
  }

  // ---------------------------------------------------------------- engine

  function create(doc, win, opts) {
    var state = { enabled: false, strict: false };
    var html = doc.documentElement;
    var lastPath = null;
    var redirectTimer = null;
    var scanQueued = false;
    var observer = null;
    var pollTimer = null;
    var log = (opts && opts.log) || function () {};

    function applyAttrs() {
      if (!html) return;
      if (state.enabled) html.setAttribute(ATTR_ON, 'on');
      else html.removeAttribute(ATTR_ON);
      if (state.strict) html.setAttribute(ATTR_STRICT, '');
      else html.removeAttribute(ATTR_STRICT);
    }

    // ---- route guard
    // force: re-evaluate the current path even if it has not changed
    // (used when the filter is switched on while already on a Reels page).
    function checkRoute(force) {
      var path = win.location.pathname;
      if (path === lastPath && force !== true) return;
      var cameFromSpaNav = lastPath !== null && lastPath !== path &&
        classifyRoute(lastPath) !== 'reels';
      lastPath = path;
      var route = classifyRoute(path);
      html.setAttribute(ATTR_ROUTE, route);

      if (route !== 'reels') {
        if (redirectTimer) { win.clearTimeout(redirectTimer); redirectTimer = null; }
        return;
      }
      if (!state.enabled) return;

      log('blocked reels route', path);
      pauseAllVideos();
      if (cameFromSpaNav && win.history.length > 1) {
        // Instagram navigated here in-page: step back to where we were.
        win.history.back();
        if (redirectTimer) win.clearTimeout(redirectTimer);
        redirectTimer = win.setTimeout(function () {
          redirectTimer = null;
          if (classifyRoute(win.location.pathname) === 'reels') {
            win.location.replace(fallbackFor(win.location.pathname));
          }
        }, 700);
      } else {
        // Landed directly on a Reels URL (external link, reload, typed URL).
        win.location.replace(fallbackFor(path));
      }
    }

    function onPopState() { checkRoute(); }

    // ---- click interception (capture phase, before Instagram's handlers)
    function onClick(e) {
      if (!state.enabled) return;
      var t = e.target;
      var a = t && t.closest ? t.closest('a[href]') : null;
      if (a && isReelHref(a.getAttribute('href'))) {
        e.preventDefault();
        e.stopImmediatePropagation();
        log('blocked reel click', a.getAttribute('href'));
      }
    }

    // ---- video handling
    function isInBlockedArea(el) {
      if (!el || !el.closest) return false;
      if (el.closest('[' + ATTR_HIDDEN + ']')) return true;
      if (el.closest('a[href*="/reel/"]')) return true;
      var article = el.closest('article');
      if (article) {
        if (article.querySelector(SEL_REEL_LINK)) return true;
        if (state.strict && html.getAttribute(ATTR_ROUTE) === 'feed') return true;
      }
      return classifyRoute(win.location.pathname) === 'reels';
    }

    function silence(video) {
      try {
        video.muted = true;
        video.removeAttribute('autoplay');
        if (!video.paused) video.pause();
      } catch (_) { /* ignore */ }
    }

    function pauseAllVideos() {
      var vids = doc.querySelectorAll('video');
      for (var i = 0; i < vids.length; i++) silence(vids[i]);
    }

    function onPlay(e) {
      if (!state.enabled) return;
      var v = e.target;
      if (v && v.tagName === 'VIDEO' && isInBlockedArea(v)) silence(v);
    }

    // ---- DOM watcher: carousels like "Suggested reels" that are not <article>s
    function hideReelCarousels() {
      if (html.getAttribute(ATTR_ROUTE) !== 'feed') return;
      var main = doc.querySelector('main') || doc.body;
      if (!main) return;
      var links = main.querySelectorAll('a[href*="/reel/"]');
      for (var i = 0; i < links.length; i++) {
        var link = links[i];
        if (link.closest('article') || link.closest('[' + ATTR_HIDDEN + ']')) continue;
        var target = null;
        var node = link.parentElement;
        // Climb while the ancestor is "only Reels": no posts, no stories, no nav.
        while (node && node !== main && node !== doc.body) {
          if (node.querySelector('article, a[href*="/p/"], a[href^="/stories/"], a[href^="/direct/"], nav, [role="navigation"]')) break;
          target = node;
          node = node.parentElement;
        }
        if (target && target.querySelectorAll('a[href*="/reel/"]').length >= 2) {
          target.setAttribute(ATTR_HIDDEN, 'carousel');
          log('hid reels carousel');
        }
      }
    }

    function scan() {
      scanQueued = false;
      checkRoute();
      if (!state.enabled) return;
      hideReelCarousels();
      var vids = doc.querySelectorAll('video');
      for (var i = 0; i < vids.length; i++) {
        if (isInBlockedArea(vids[i])) silence(vids[i]);
      }
    }

    function queueScan() {
      if (scanQueued) return;
      scanQueued = true;
      (win.requestAnimationFrame || win.setTimeout)(scan, 16);
    }

    // ---- public API
    function start(initial) {
      if (initial) { set(initial); } else { set({ enabled: true, strict: true }); }
      // At document_start the <html> element may not exist yet. Wait for it
      // (this resolves before any page content is parsed).
      if (!doc.documentElement) {
        var waiter = new win.MutationObserver(function () {
          if (!doc.documentElement) return;
          waiter.disconnect();
          boot();
        });
        waiter.observe(doc, { childList: true });
      } else {
        boot();
      }
    }

    function boot() {
      html = doc.documentElement;
      injectStyle(doc);
      applyAttrs();
      doc.addEventListener('click', onClick, true);
      doc.addEventListener('play', onPlay, true);
      win.addEventListener('popstate', onPopState, true);
      observer = new win.MutationObserver(queueScan);
      observer.observe(html, { childList: true, subtree: true });
      // SPA navigations via pushState are invisible to content scripts;
      // a cheap path poll catches them within ~150ms.
      pollTimer = win.setInterval(onPopState, 150);
      checkRoute();
      if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', queueScan);
      else queueScan();
    }

    function set(next) {
      if (typeof next.enabled === 'boolean') state.enabled = next.enabled;
      if (typeof next.strict === 'boolean') state.strict = next.strict;
      applyAttrs();
      if (html && state.enabled && lastPath !== null) { checkRoute(true); queueScan(); }
    }

    function stop() {
      doc.removeEventListener('click', onClick, true);
      doc.removeEventListener('play', onPlay, true);
      win.removeEventListener('popstate', onPopState, true);
      if (observer) observer.disconnect();
      if (pollTimer) win.clearInterval(pollTimer);
      state.enabled = false;
      applyAttrs();
    }

    return { start: start, set: set, stop: stop, scan: scan, state: state };
  }

  root.ISYAReels = {
    create: create,
    isReelHref: isReelHref,
    classifyRoute: classifyRoute,
    fallbackFor: fallbackFor,
    CSS: CSS
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);


ISYAReels.create(document, window).start(ISYA_SETTINGS);
