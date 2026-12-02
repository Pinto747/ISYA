# ISYA Reels Eliminator

Instagram without Reels, running locally on your iPhone. DMs, feed posts, Stories, profiles, comments, likes, follows and search all keep working. Reels are hidden before they render, Reel links can't be opened, and any Reels page bounces you back.

Read [docs/FEASIBILITY.md](docs/FEASIBILITY.md) first. Short version: iOS does not let any third-party software modify the official Instagram app (only jailbreaks or modified Instagram builds can, and both put your account at risk). So this filters **Instagram's official website in Safari**, logged in with your normal account through Instagram's own login page, and gives you a home-screen icon and an optional redirect so it replaces the app in daily use.

## What gets blocked

| Where | What happens |
|---|---|
| Bottom navigation | Reels tab removed |
| Home feed | Reel posts and "Suggested reels" carousels removed. Strict mode (default ON) also removes feed videos, since Instagram turns every new video into a Reel |
| Explore and search | Reel tiles blanked and untappable |
| Profiles | Reels tab removed, Reel tiles in the grid blanked |
| DMs | Shared Reels replaced by a "Reel hidden" placeholder, tap does nothing. Everything else in DMs untouched |
| Stories | Never touched |
| Any Reel URL (`/reels/`, `/reel/…`, `/user/reel/…`) | Page blanks instantly and returns you to where you were, the home feed, or that user's profile |

## Pick an install route

**Route A: native Safari extension (recommended, no third-party apps).** Needs a Mac with Xcode once.

**Route B: Userscripts app (no Mac, 3 minutes).** Same filter code, runs inside the free open-source "Userscripts" Safari extension from the App Store.

Both run 100% on the iPhone. Nothing is sent anywhere; there is no server.

### Route A: native Safari extension

Requirements: a Mac with Xcode 16 or newer, Node.js 18+, your iPhone and a USB cable, an Apple ID (free works; see the note on expiry below).

1. On the Mac, clone this repo and go into the folder:
   ```
   git clone https://github.com/pinto747/isya.git
   cd isya/reels-eliminator
   ```
2. Generate the Xcode project (use any unique reverse-domain ID you like):
   ```
   BUNDLE_ID=com.yourname.isyareels npm run xcode
   ```
   This builds `extension/core.js` and runs Apple's `safari-web-extension-converter`, producing `ios/ISYA Reels Blocker/ISYA Reels Blocker.xcodeproj`.
3. Open that `.xcodeproj` in Xcode. Click the project in the sidebar, then for **both** targets ("ISYA Reels Blocker" and "ISYA Reels Blocker Extension") go to **Signing & Capabilities** and pick your Team (your Apple ID; add it under Xcode > Settings > Accounts if it is not listed).
4. On the iPhone: **Settings > Privacy & Security > Developer Mode > On** (the phone restarts). Plug it in and tap **Trust** if asked.
5. In Xcode, choose your iPhone as the run destination at the top and press **Run** (⌘R). The small container app opens on the phone; you can close it.
6. If iOS says "Untrusted Developer": **Settings > General > VPN & Device Management**, tap your Apple ID, **Trust**.
7. Turn the extension on: **Settings > Apps > Safari > Extensions > ISYA Reels Blocker > Allow Extension**. Under permissions set **instagram.com** to **Allow** (or "All Websites").
8. Open `https://www.instagram.com` in Safari and log in. If Safari shows a puzzle icon or asks for permission, tap it, choose ISYA Reels Blocker, then **Always Allow on This Website**.

**ON/OFF switch:** in Safari on instagram.com, tap the page menu button (the `aA` / puzzle icon in the address bar) > **ISYA Reels Blocker**. You get two switches: **Block Reels** and **Strict mode**. Changes apply instantly, no reload.

**Expiry:** with a free Apple ID, iOS stops launching sideloaded apps after 7 days. Plug the phone into the Mac and press Run again. A paid Apple Developer account ($99/yr) makes it last a year.

### Route B: Userscripts app (no Mac)

1. Install **Userscripts** (by Justin Wasack, free, open source) from the App Store and open it once. Tap **Change save location** and pick a folder, e.g. *On My iPhone > Userscripts*.
2. **Settings > Apps > Safari > Extensions > Userscripts > Allow Extension**, and set **instagram.com** (or All Websites) to **Allow**.
3. Put `userscript/isya-reels-blocker.user.js` into that folder. Easiest ways: AirDrop it to the phone and choose Files > the Userscripts folder, or save it via iCloud Drive into that folder. Alternative: in Safari, tap the Userscripts extension icon > **+** > **New JS**, paste the whole file and save.
4. Open `https://www.instagram.com` in Safari. Done.

**ON/OFF switch:** Safari page menu > **Userscripts** > the toggle next to "ISYA Reels Blocker", then pull to refresh. To turn off Strict mode, edit `strict: true` to `strict: false` near the top of the script.

## Make it feel like the app

1. **Home-screen icon.** Open the **Shortcuts** app > **+** > add action **Open URLs** with `https://www.instagram.com/`. Name it "Instagram", tap the share/info button > **Add to Home Screen**, and use `assets/appicon-1024.png` or any icon you like. Put it where the Instagram app was. (Do not use Safari's own "Add to Home Screen" for instagram.com: iOS runs those as standalone web apps, where Safari extensions do not run, so Reels would come back.)
2. **Stay logged in.** Safari keeps your instagram.com login. Avoid Private Browsing tabs, where extensions are off unless you allow them.
3. **Optional lock-in, so the Reels-heavy app can't pull you back.** Pick one:
   * **Shortcuts > Automation > + > App > Instagram > Is Opened > Run Immediately**, action **Open URLs** `https://www.instagram.com/`. Opening the real app now bounces you into the filtered Safari version.
   * **Settings > Screen Time > App Limits > Add Limit > Instagram, 1 minute.** The app stays installed for emergencies, but it is not your default anymore.
4. **Links from other apps.** Instagram links in Messages, WhatsApp etc. open the official app if it is installed. Long-press and choose **Open in Safari**, or offload the app (**Settings > General > iPhone Storage > Instagram > Offload App**) so links fall back to Safari. Offloading keeps your data and can be undone with one tap.

## Limitations

1. This is Instagram's website in Safari, not the native app. No DM push notifications, no live video, fewer camera effects. Everything you listed (DMs, posts, Stories, profiles, comments, likes, following, search) works on the web.
2. Detection is based on Reel URLs, which Instagram can't change without breaking every shared Reel link. If Instagram ever changes them, update the patterns at the top of `src/core.js`, run `npm run build`, and reinstall (Route A: press Run in Xcode; Route B: replace the file).
3. Strict mode hides all home-feed videos. Turn it off if you want non-Reel videos back.
4. A shared Reel in DMs that opens as an overlay without changing the URL could start playing; its preview is hidden and taps on it are blocked, so this needs deliberate effort.
5. Tests run against Instagram-shaped fixture pages in Chromium, not against the live, logged-in instagram.com, and not in Safari's WebKit engine (not available in the build environment). The CSS (`:has()`, Safari 15.4+) and APIs used are all supported by iOS Safari, but do a quick on-device check after installing: open the feed, Explore, a profile, a DM thread and a Story.

## Project layout

```
src/core.js                 The filter (single source of truth)
extension/                  Safari Web Extension (manifest, content glue, popup with switches)
extension/core.js           Generated from src/core.js
userscript/*.user.js        Generated from src/core.js
scripts/build.mjs           Generates the two files above
test/run-tests.mjs          52 end-to-end checks across feed, Explore, profile, DMs, Stories, Reel URLs, toggles
test/fixtures/              Instagram-shaped pages used by the tests
docs/FEASIBILITY.md         The technical assessment and ranking of approaches
```

Development: `npm test` builds and runs all checks (needs Playwright with Chromium).
