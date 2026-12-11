# What Am I Signing?

Paste, upload or photograph a lease, quote, service agreement or contract and get:

- a one-paragraph plain-language summary
- a key terms table (money, dates, length, cancellation, renewal, deposits, fees, penalties)
- red flags rated high / medium / low, each with the exact words from the document and why it matters
- questions to ask before you sign
- what is missing or unclear, and what looks normal
- a shareable "Watch out for this" image of the red flags, plus a copy-as-text button

Made for renters, homeowners and small business owners. Free, and it runs entirely in your browser.

> **This is not legal advice. For anything important, talk to a lawyer.**
> The AI can miss things or get them wrong. Always check the quotes against your document.

## How to use

1. **Get a free key.** Go to <https://aistudio.google.com/apikey>, make a Gemini API key, and paste it into **Settings** in the app. Press **Save**.
2. **Add your document.** Paste the text, upload a PDF (up to 14 MB), or take up to 6 photos of the pages. Pick the kind of document and who you are (tenant, customer, contractor...).
3. **Press "Check this document".** Read the summary, red flags and questions. Make a shareable image or copy the results as text if you want to send them to someone.

## Privacy

- There is no server. The page sends your document straight from your browser to Google's Gemini API, using **your** key.
- Nothing you check is saved. Only your API key (and model setting, if you change it) is kept, in your browser's local storage. **Forget my key** removes it. **Clear** wipes the screen.
- On Gemini's free tier, Google may use what you send to improve its products. Don't send private documents you're not okay with sharing.
- The key is sent only in the `x-goog-api-key` header to `generativelanguage.googleapis.com`. No key is built into the code.

## Settings

- **AI model:** defaults to `gemini-3.1-flash-lite`. You can type another Gemini model id in Settings.

## Run it locally

It is a static site with no build step and no dependencies. ES modules need to be served over http, so run any simple local server from this folder, for example:

```sh
python3 -m http.server 8000
# then open http://localhost:8000
```

It can also be hosted as-is on any static host (for example GitHub Pages).

### Tests

The pure logic (reading and checking the AI's JSON, sorting red flags, building the copy text, error messages, request body) has tests that run with plain Node 18+ and nothing to install:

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
- `test/logic.test.js` - tests

## License

MIT. See [LICENSE](LICENSE).
