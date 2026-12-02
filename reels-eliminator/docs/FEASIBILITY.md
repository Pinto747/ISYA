# Instagram Reels Eliminator: Technical Feasibility Assessment

Target: a stock (non-jailbroken) iPhone on a current iOS release (iOS 18 / iOS 26).

## The hard truth about the official Instagram app

On a stock iPhone, no third-party app, Shortcut, extension or accessibility feature can see inside the official Instagram app or change what it shows. This is not a gap in effort; it is the core of iOS's security model:

1. **App sandboxing.** Every App Store app runs in its own sandbox. An app cannot read another app's view hierarchy, inject code into it, draw over it, or send it taps. iOS has no equivalent of Android's `AccessibilityService` or "draw over other apps" permission.
2. **Accessibility APIs are consumer-only.** VoiceOver, Switch Control, AssistiveTouch and Guided Access are Apple's own system features. Third-party apps cannot register as accessibility services that read other apps' screens.
3. **Screen Time / Family Controls API** (`ManagedSettings`, `DeviceActivity`) can shield an entire app or block web domains. It cannot block one tab or one content type inside an app.
4. **Network filtering** (`NEFilterDataProvider`, on-device VPN, DNS filters) only sees hostnames, not URLs or content. Instagram serves Reels, Stories, feed videos and DMs over the same API host (`i.instagram.com`) and the same CDN hosts, with certificate pinning. Blocking Reels at the network layer would break Stories and DMs too.
5. **ReplayKit Broadcast Extensions** can receive frames of the whole screen while a broadcast is running, so on-device detection of the Reels UI is technically possible. But the extension cannot act on Instagram: it cannot cover, skip or close anything. At most it could fire a notification after the fact. It also needs a red "recording" indicator permanently on screen and has a ~50 MB memory cap.
6. **Shortcuts automations** can trigger when the Instagram app opens or closes. They cannot see what is on screen inside it.

The only ways to actually remove Reels from inside the official app are a **jailbreak tweak** or a **re-signed, modified Instagram IPA** (e.g. "Instagram++"-style builds). Both are ruled out by your own requirement: they violate Instagram's Terms of Use, have led to account suspensions, require handing your login to an unofficial binary, and (for jailbreaks) are not available on current iOS releases anyway.

**Conclusion:** "Official Instagram app, with Reels removed" cannot be built on a stock iPhone. What *can* be built, fully on-device, is Instagram's own official website (`instagram.com`, served by Instagram, logged in with your real account through Instagram's own login page) running in Safari with a local Reels filter injected into it. That is the recommended architecture below.

## What the official Instagram website supports on iPhone Safari

Direct messages (inbox, threads, sending, reactions), feed posts, Stories, profiles, comments, likes, follow/unfollow, followers/following lists, search and Explore all work on mobile `instagram.com`. Posting from the web is supported. Missing compared to the app: some camera effects, live video, and push notifications for DMs (Safari web push only works for Home Screen web apps, which do not run extensions).

## Approaches ranked

Scores are 1 (poor) to 5 (excellent).

| Rank | Approach | Eliminates Reels | Reliability | Ease of install | iOS compatibility | Preserves everything else | Verdict |
|---|---|---|---|---|---|---|---|
| 1 | **Native Safari Web Extension** (iOS container app + content script on instagram.com) | 5 | 4 | 3 | 5 | 4 | **Recommended.** Fully local, no third-party dependencies, CSS hides Reels before they paint, native toggle. Needs a Mac with Xcode to install once. |
| 2 | **Userscript via the free "Userscripts" Safari extension** (same filter code) | 5 | 4 | 5 | 5 | 4 | **Recommended fallback / no-Mac route.** Same filter, installs in 3 minutes from the App Store. Relies on a third-party (open source) extension. |
| 3 | Safari Content Blocker (declarative JSON rules only) | 2 | 3 | 3 | 5 | 4 | Can hide elements with simple CSS selectors and block URLs, but cannot use JS for route guarding, click interception or pausing hidden videos. Strictly weaker than #1. |
| 4 | Screen Time: block the Instagram app, allow instagram.com | 0 alone | 5 | 5 | 5 | n/a | Not a Reels filter, but a useful **companion** to #1/#2 so the Reels-heavy app is not one tap away. |
| 5 | Shortcuts automation: "When Instagram opens, open instagram.com in Safari" | 0 alone | 3 | 4 | 5 | n/a | Companion only. Redirects muscle memory from the app icon to the filtered Safari experience. |
| 6 | ReplayKit screen-broadcast detector app | 1 | 2 | 2 | 3 | 5 | Can notice Reels but cannot remove them. Battery drain, recording indicator always on. Not worth building. |
| 7 | On-device VPN / DNS / NEFilter blocking | 1 | 1 | 3 | 4 | 1 | Cannot tell Reels apart from Stories/DMs; breaks the app. Rejected. |
| 8 | Instagram's own settings (Quiet mode, "Not interested", content preferences) | 1 | 2 | 5 | 5 | 5 | Reduces Reels a bit, never removes them. |
| 9 | Jailbreak tweak / modified IPA | 5 | 2 | 1 | 1 | 4 | Rejected: account-ban risk, unofficial binary handles your credentials, unavailable on current iOS. |

## Recommended architecture

**Safari Web Extension running locally on the iPhone, filtering Instagram's official website, with Screen Time + a Shortcut as optional lock-in.**

```
iPhone
 ├─ ISYA Reels Blocker.app        (tiny container app, required by iOS to ship an extension)
 │   └─ Safari Web Extension
 │        ├─ core.js     → the filter (shared with the userscript build)
 │        ├─ content.js  → reads the ON/OFF + Strict settings, starts the filter
 │        └─ popup       → ON/OFF switch and Strict switch (Safari "aA" / puzzle menu)
 └─ Safari → https://www.instagram.com  (official site, official login)
```

How the filter removes Reels, layered from fastest to slowest:

1. **CSS injected at `document_start`**, before Instagram renders anything. Uses URL-based selectors (`/reel/`, `/reels/`) and `:has()` so Reels are hidden by the browser's style engine in the same frame they are inserted. No flash, no JS delay.
   * Reels tab in the bottom nav and the Reels tab on profiles: removed.
   * Feed posts that are Reels: the whole post is removed.
   * Explore, search and profile grid tiles that are Reels: blanked and made untappable.
   * Reels shared in DMs: replaced with a "Reel hidden" placeholder so the conversation still makes sense.
2. **Click interception** (capture phase, runs before Instagram's React handlers): any tap on a link to a Reel is cancelled.
3. **Route guard**: if the URL ever becomes a Reels URL (an external link, a swipe, a programmatic navigation), the page is blanked instantly and sent back (history back, or to home / the profile).
4. **DOM watcher** (`MutationObserver`): handles infinite scroll and dynamic content: hides "Suggested reels" carousels and pauses/mutes any video inside hidden content.
5. **Strict mode** (default ON): since 2022 Instagram turns every new feed video into a Reel, even when the link says `/p/`. Strict mode also hides video posts in the home feed and video tiles in grids. Stories and DMs are never touched by Strict mode.

Detection is anchored on **URLs**, not CSS class names or button text. Instagram scrambles class names on every deploy and localises labels, but Reel URLs are public, shareable and stable, which is what makes this approach maintenance-light.

## Honest limitations

1. It filters Instagram in **Safari**, not in the official app. That is a hard iOS limit (see above). Screen Time + the Shortcut close the loophole of opening the app instead.
2. Safari extensions do **not** run in Home Screen web apps, so the home-screen icon must open a Safari tab (the included Shortcut does this), and you will not get DM push notifications from the web.
3. Instagram can change its web markup. The URL-based detection survives normal redesigns; if Instagram ever stops using `/reel/` URLs, the selectors in `src/core.js` need an update.
4. A Reel shared in a DM that opens in an overlay *without* changing the URL may still play briefly before the DOM watcher catches it. The preview itself is hidden, so this requires deliberately tapping a hidden placeholder.
5. Strict mode hides *all* home-feed videos, including the rare non-Reel video. Turn Strict off in the popup if you want those back.
6. A free Apple ID signs the container app for 7 days, after which you reconnect to Xcode and press Run again. A paid Apple Developer account ($99/yr) signs it for a year. The userscript route has no expiry.
