# What Am I Signing?

Paste, upload or photograph a lease, quote, service agreement or contract and get:

- a one-paragraph plain-language summary
- a key terms table (money, dates, length, cancellation, renewal, deposits, fees, penalties)
- red flags rated high / medium / low, each with the exact words from the document and why it matters
- questions to ask before you sign
- what is missing or unclear, and what looks normal
- a one-tap **Share** of the red flags (image where your phone supports it, text otherwise), plus a copy-as-text button

Made for renters, homeowners and small business owners. Free, and it runs entirely in your browser.

## Install on your phone

It works like an app once added to your home screen (opens full screen, loads fast, works offline until you check a document).

- **iPhone / iPad (Safari):** tap the Share button, then **Add to Home Screen**.
- **Android (Chrome):** tap **Add to home screen** at the bottom of the page if you see it, or open the menu (three dots) and choose **Install app** / **Add to Home screen**.

On Android, once installed, you can also select text in another app (an email, a note) and **Share** it to "Am I Signing?" to paste it straight in.

## What's new

- **Install to home screen** with its own icon (web app manifest + service worker). The app shell is kept on the device; calls to Gemini always go straight to the network and are never cached.
- **Link previews**: sharing the site link shows a title, description and preview image.
- **One-tap Share**: the red flags image is made as soon as results show, so Share opens the share sheet straight away. Falls back to sharing text, then copying, then downloading the image. Shared images and text list red flag titles only, never your document's words.
- **Past checks, on this device only**: keeps the summary, red flags and questions the app wrote, so you can look back. Never the document, its text, its file name or its exact quotes. One switch turns it off, and **Delete all past checks** wipes it.
- **Better on phones**: dark mode, room for the notch and home bar when installed, bigger tap targets.
- **iPhone photos**: the file picker takes PDFs or photos. If a browser can't open a photo (for example an iPhone HEIC photo outside Safari), you get a plain message asking for a JPG, a screenshot or a PDF.

> **This is not legal advice. For anything important, talk to a lawyer.**
> The AI can miss things or get them wrong. Always check the quotes against your document.

## How to use

1. **Get a free key.** Go to <https://aistudio.google.com/apikey>, make a Gemini API key, and paste it into **Settings** in the app. Press **Save**.
2. **Add your document.** Paste the text, upload a PDF (up to 14 MB), or take up to 6 photos of the pages. Pick the kind of document and who you are (tenant, customer, contractor...).
3. **Press "Check this document".** Read the summary, red flags and questions. Make a shareable image or copy the results as text if you want to send them to someone.

## Privacy

- There is no server. The page sends your document straight from your browser to Google's Gemini API, using **your** key.
- Your document is never saved. Your API key (and model setting, if you change it) is kept in your browser's local storage. **Forget my key** removes it. **Clear** wipes the screen.
- **Past checks** keeps only the summary, red flags and questions the app wrote, in this browser. Turn it off or **Delete all past checks** in the Past checks panel.
- Share and the shareable image show red flag titles and short explanations only, never the document's text or quotes.
- No analytics, trackers, cookies or outside scripts.
- On Gemini's free tier, Google may use what you send to improve its products. Don't send private documents you're not okay with sharing.
- The key is sent only in the `x-goog-api-key` header to `generativelanguage.googleapis.com`. No key is built into the code.

- **BY5 links:** one short line under the results (for contractors) and a footer line link to BY5's free sign-up. Links carry UTM tags that say only which tool and spot the click came from (built in `js/by5-link.js`).

## Settings

- **AI model:** defaults to `gemini-3.1-flash-lite`. You can type another Gemini model id in Settings.

## Google Play

This app can also ship on Google Play as a Trusted Web Activity (TWA): a small Android app that opens the live site
(<https://wheelereli94-blip.github.io/what-am-i-signing/>) full screen in Chrome, with no browser bar.

- `android/twa-manifest.json`: the [Bubblewrap](https://github.com/GoogleChromeLabs/bubblewrap) config. Package name
  `app.by5.whatamisigning`, launcher name "Am I Signing", version 1.0.0 (code 1).
- `android/.gitignore`: keeps signing keys and build outputs out of git.
- `play/listing.md`: store listing draft (name, descriptions, content rating, Data safety and App access answers, screenshot list).
- `play/icon-512.png` and `play/feature-graphic.png`: store graphics. Redraw with `python3 tools/make-play-images.py`.
- `privacy.html`: the privacy policy (linked in the footer; use its live address in Play Console).

The build happens **after the site is public**, because Bubblewrap downloads the icons from the live site and the
Android app checks `https://wheelereli94-blip.github.io/.well-known/assetlinks.json` (in the
`wheelereli94-blip.github.io` repo) to open without a browser bar. Then, on a computer with Node:

1. `npm i -g @bubblewrap/cli`
2. In `android/`, create your own signing key (keep the file and its passwords safe; they are never committed):
   `keytool -genkeypair -v -keystore android.keystore -alias android -keyalg RSA -keysize 2048 -validity 10000`
3. In `android/`: `bubblewrap update --skipVersionUpgrade` (creates the Android project from `twa-manifest.json`),
   then `bubblewrap build`. Upload `app-release-bundle.aab` in Play Console.
4. In Play Console, open App integrity, copy the app signing key's SHA-256 fingerprint and paste it into
   `.well-known/assetlinks.json` in the user-site repo for `app.by5.whatamisigning`.

Bubblewrap's Android template targets API level 36, which Google Play requires for new apps (`twa-manifest.json` has no
target SDK setting; `minSdkVersion` is Bubblewrap's default, 24). For each new release, raise `appVersionCode` and
`appVersionName` (for example with `bubblewrap update`).

## Run it locally

It is a static site with no build step and no dependencies. ES modules need to be served over http, so run any simple local server from this folder, for example:

```sh
python3 -m http.server 8000
# then open http://localhost:8000
```

It can also be hosted as-is on any static host (for example GitHub Pages, served from a sub-folder; all paths are relative). The service worker only runs over https or on localhost.

When you change any app file, bump `CACHE_VERSION` in `sw.js` so installed copies pick up the new files cleanly.

### Tests

The pure logic (reading and checking the AI's JSON, sorting red flags, building the copy and share text, past-checks storage, error messages, request body) and the install/offline/preview files have tests that run with plain Node 18+ and nothing to install:

```sh
node --test
```

## Files

- `index.html`, `styles.css` - the page
- `js/app.js` - page wiring
- `js/gemini.js` - prompt, response schema and the Gemini call
- `js/logic.js` - pure logic (tested)
- `js/card.js` - draws the shareable image
- `js/files.js` - reads PDFs and shrinks photos
- `js/history.js` - past checks kept on this device (tested)
- `sw.js` - service worker (offline app shell)
- `manifest.webmanifest`, `icons/` - install to home screen
- `og-image.png` - link preview image
- `tools/make-images.py` - redraws the icons and preview image (needs Python + Pillow; not needed to run the app)
- `test/` - tests

## License

MIT. See [LICENSE](LICENSE).
