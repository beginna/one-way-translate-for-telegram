# TG OnlyTranslate

A browser extension for **Chrome** and **Firefox** that automatically translates
[Telegram Web](https://web.telegram.org) into your preferred language: messages,
media captions, channel names and channel descriptions. Every message is
translated on its own, so chats that mix several languages work too.

> **Status:** version 1.0 (all seven planned milestones done), tested in Firefox
> and Brave. Not published in a browser store yet.

## Features

- Works with both web clients, `web.telegram.org/a/` and `web.telegram.org/k/`
- Every incoming message (and media caption) is translated on its own. Messages
  that are already in your language or in a language on your "never translate"
  list, and your own messages, stay untouched.
- Replaces the text in place; a small toggle icon next to the message switches
  between translation and original.
- Keeps formatting, links, mentions, hashtags, emojis, custom emojis and line breaks.
- Channel and chat names in the header, the chat list and the info panel stay
  original; the translation appears as a tooltip. Channel descriptions are
  translated (original as tooltip).
- Free translation services without an API key: Google Translate, the browser's
  built-in on-device Translator API (Chrome-based browsers) and Microsoft
  Translator (off by default, see "Known limitations"). If a service fails, the
  next one is used. Requests are batched, a service is paused after errors, and
  translations are cached persistently.
- Settings page (opens in a tab): on/off, target language, "translate this chat",
  "never translate" languages, order of the services, clear cache. English and
  German user interface.

## Privacy

- **The text of the messages you read is sent to the translation service you
  enabled** (Google Translate by default). Nothing else is sent: no account, no
  chat list, no contacts, no identifiers. Check the privacy policy of the
  service you use. The browser's own translator works on your device only.
- Text that is already in your language is detected locally and not sent anywhere.
- Settings are stored in the browser (`storage.sync`, may sync with your browser
  account). The translation cache is stored locally (`storage.local`, limited in
  size) and can be cleared on the settings page.
- No tracking, no analytics, no ads, no remote code.

## Permissions

- `storage`: settings and translation cache
- `https://web.telegram.org/*`: read and translate the chat contents
- `https://translate.googleapis.com/*`: Google Translate
- `https://edge.microsoft.com/*`, `https://api-edge.cognitive.microsofttranslator.com/*`:
  Microsoft Translator (free endpoint of the Edge browser, short-lived token)

No other permissions.

## Known limitations

- Microsoft Translator uses the free endpoint of the Edge browser. At the time of
  writing its token address returns "404", so the service does not work and is
  off by default.
- The browser's own translator is not available in Firefox. In Chrome the browser
  has to download the language models once.
- Telegram changes its web pages from time to time. All page-specific selectors
  are in `src/content/adapters/`; if something stops working, only these need a fix.
- Not translated: the Telegram interface, link previews and your own messages.
- The Web A chat list and info panel were built from the Telegram source code and
  are not verified on the real page yet.

## Development

Requirements: [Node.js](https://nodejs.org) 20 or newer.

```bash
npm install            # install dependencies
npm run dev            # start Chrome with the extension and live reload
npm run dev:firefox    # same for Firefox
npm run build          # production build for Chrome  -> .output/chrome-mv3
npm run build:firefox  # production build for Firefox -> .output/firefox-mv3
npm test               # run unit tests (Vitest)
npm run compile        # type check
```

The project uses [WXT](https://wxt.dev), a framework that builds one TypeScript
code base into extensions for several browsers (Manifest V3).

```
src/
  entrypoints/
    background.ts      # background script: talks to the translation services
    content/           # content script: runs inside web.telegram.org
    options/           # settings page (opens in a tab)
    popup/             # invisible popup that opens the settings page
  content/             # finding messages, replacing text, toggle icon
    adapters/          # CSS selectors per Telegram client (web-a.ts, web-k.ts)
  translation/         # translation service, cache, providers (google.ts, …)
  utils/               # settings, language codes, message types
public/
  _locales/en|de/      # UI texts (English default, German)
  icon/                # extension icons
tests/                 # unit tests
wxt.config.ts          # WXT config, manifest and permissions
```

To add a translation service, implement `TranslationProvider` from
`src/translation/providers/types.ts` and register it in
`src/translation/registry.ts`.

## License

[MIT](LICENSE)
