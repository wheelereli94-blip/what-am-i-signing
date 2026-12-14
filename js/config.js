// Settings for this tool's extras, all in one place. Same shape in every free BY5 tool.
// - analytics: anonymous usage stats sent to PostHog (see js/track.js). The key below is PostHog's
//   public client-side project key, which is meant to sit in front-end code. Set key to '' to turn
//   stats off everywhere, or change host/key to send them to another PostHog project.
// - ads: an empty, hidden sponsor slot below results. Set enabled: true only once an ad or sponsor
//   card is ready to drop into <aside id="sponsor-slot"> (and update privacy.html and the Play
//   Data safety form first). No ad network code is loaded today.
// - onboarding: the three steps on the first-run "How it works" card.
// - by5CtaText: the wording of the BY5 note after results (see js/cta.js). BY5 does not include this
//   tool inside its app yet, so do not say "Get this free in BY5" until it does. Keep the same text
//   in index.html (#by5-cta-text) so the page reads the same before the script runs.

export const CONFIG = {
  app: 'what-am-i-signing',
  // BY5 free tries server (by5-tools-api/free-tries). '' = off: people need their own key.
  freeTriesUrl: '',
  appName: "What Am I Signing?",
  version: '1.1.0',
  url: 'https://wheelereli94-blip.github.io/what-am-i-signing/',
  analytics: {
    host: 'https://us.i.posthog.com',
    key: 'phc_vw5Kr6upsKuYpKASdLhazjaT5trsWjWCBMFCuCWiPPxC',
  },
  ads: { enabled: false },
  by5CtaText: 'Contractor or run a service business? BY5 is free to start: scheduling, quotes, invoices and more.',
  onboarding: {
    steps: [
      "Add your own free Gemini key in Settings (it stays in this browser).",
      "Paste the document, upload a PDF or take photos of the pages, and pick your role.",
      "Read the summary, red flags and questions to ask. It is not legal advice.",
    ],
    keyNote: "The check needs one. It is free with a Google account.",
    buttonClass: 'onboard-btn',
  },
};
