# TG OnlyTranslate

A browser extension for **Chrome** and **Firefox** that automatically translates
[Telegram Web](https://web.telegram.org) into your preferred language: messages,
media captions, channel names and channel descriptions. Every message is
translated on its own, so chats that mix several languages work too.

> **Status:** feature complete for the first version (milestone 7 of 7), tested
> in Firefox and Brave. Not yet published in a browser store.

*Deutsche Anleitung weiter unten: [Auf Deutsch](#auf-deutsch).*

## Features

- Works with both web clients, `web.telegram.org/a/` and `web.telegram.org/k/`
- Every incoming message is translated on its own (also media captions); chats that
  mix languages work. Messages already in your language, in a language on your
  "never translate" list, and your own messages stay untouched.
- Replaces the text in place; a small toggle icon next to the message switches
  between translation and original
- Keeps formatting, links, mentions, hashtags, emojis, custom emojis and line breaks
- Channel and chat names in the header, chat list and info panel stay original; the
  translation appears as a tooltip. Channel descriptions are translated (original as tooltip).
- Free translation services without an API key: Google Translate, the browser's
  built-in on-device Translator API (Chrome-based browsers) and Microsoft
  Translator (off by default, see below). Automatic fallback to the next service,
  batching, rate limiting with pauses after errors and a persistent cache.
- Settings page (opens in a tab): on/off, target language, "translate this chat",
  "never translate" languages, order of the services, clear cache. English and German UI.

## Privacy

- **The text of the messages you read is sent to the translation service you
  enabled** (Google Translate by default). Nothing else is sent: no account,
  no chat list, no contacts, no identifiers. Check the privacy policies of the
  service you use. The browser's own translator works on your device only.
- Settings are stored with the browser (`storage.sync`, may sync with your browser
  account); the translation cache is stored locally (`storage.local`, limited in
  size) and can be cleared on the settings page.
- No tracking, no analytics, no ads, no remote code.
- Texts that are already in your language are detected locally and not sent anywhere.

## Known limitations

- Microsoft Translator uses the free endpoint of the Edge browser. At the time of
  writing the token address returns "404", so it does not work and is off by default.
- The browser's own translator is not available in Firefox. In Chrome it needs the
  language models to be downloaded once by the browser.
- Telegram changes its web pages from time to time. All page-specific selectors are
  in `src/content/adapters/`; if something stops working, only these need a fix.
- Not translated: the Telegram interface, link previews, your own messages.
- Web A chat list and info panel were built from the Telegram source code and are
  not verified on the real page.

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
    background.ts      # background script: talks to translation services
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

## Permissions

- `storage`: save your settings and the translation cache
- `https://web.telegram.org/*`: read and translate the chat contents
- `https://translate.googleapis.com/*`: Google Translate
- `https://edge.microsoft.com/*`, `https://api-edge.cognitive.microsofttranslator.com/*`:
  Microsoft Translator (free endpoint of the Edge browser, short-lived token)

No other permissions. No tracking, no analytics.

## License

[MIT](LICENSE)

---

## Auf Deutsch

### Was ist das?

TG OnlyTranslate übersetzt Telegram Web automatisch in deine Wunschsprache.
Aktueller Stand: Meilenstein 7 von 7 (erste Version fertig). In Telegram Web A (`/a/`) und Web K (`/k/`) werden Nachrichten und
Bildunterschriften mit Google Translate oder dem eingebauten Übersetzer des
Browsers (nur Chrome-basiert) übersetzt. Microsoft Translator ist eingebaut, aber ausgeschaltet, weil
der kostenlose Zugang derzeit nicht funktioniert. Kanal- und Chat-Namen bleiben im Original, die Übersetzung
erscheint beim Darüberfahren als Tooltip; Kanalbeschreibungen werden übersetzt. Fällt ein Dienst aus, wird automatisch der nächste in der
Reihenfolge der Einstellungsseite genutzt. Übersetzungen werden zwischengespeichert (Einstellungsseite:
„Cache leeren“).

**Datenschutz:** Der Text der Nachrichten, die du liest, wird an den Übersetzungsdienst gesendet, den du
eingeschaltet hast (standardmäßig Google Translate). Sonst wird nichts gesendet: kein Konto, keine
Kontakte, keine Kennungen. Kein Tracking, keine Statistik. Nachrichten, die schon in deiner Sprache sind,
werden lokal erkannt und nirgends hingeschickt. Der Übersetzer des Browsers arbeitet nur auf deinem Gerät.

### Erweiterung in Chrome laden

1. Chrome öffnen und in die Adresszeile `chrome://extensions` eingeben.
2. Oben rechts den **Entwicklermodus** einschalten.
3. Auf **„Entpackte Erweiterung laden“** klicken.
4. Den Ordner **`chrome-mv3`** auswählen (beim Selberbauen: `.output/chrome-mv3`).
5. Nach einer neuen Version: in `chrome://extensions` beim Eintrag auf das
   **Neu-laden-Symbol** (kreisförmiger Pfeil) klicken.

### Erweiterung in Firefox laden

1. Firefox öffnen und `about:debugging#/runtime/this-firefox` eingeben.
2. Auf **„Temporäres Add-on laden…“** klicken.
3. Im Ordner **`firefox-mv3`** die Datei **`manifest.json`** auswählen.
4. Firefox fragt nach dem Zugriff auf web.telegram.org bzw. nach der
   Datenübertragung: zustimmen. Falls nicht gefragt wird: Puzzle-Symbol in der
   Symbolleiste → Zahnrad bei TG OnlyTranslate → **„Immer auf web.telegram.org
   erlauben“**.
5. Temporäre Add-ons verschwinden, wenn Firefox geschlossen wird. Danach die
   Schritte einfach wiederholen.

### Testen, ob es läuft

1. `https://web.telegram.org/a/` öffnen und einen Kanal in einer anderen
   Sprache öffnen.
2. Fremdsprachige Nachrichten erscheinen nach kurzer Zeit übersetzt. Rechts
   neben der Nachricht ist ein kleines Übersetzungs-Symbol: Klick darauf zeigt
   das Original, nochmal klicken wieder die Übersetzung.
3. Nachrichten in deiner Sprache und deine eigenen Nachrichten bleiben unverändert.
4. Ein Klick auf das Erweiterungs-Symbol öffnet die **Einstellungsseite** in
   einem Tab: Übersetzung ein/aus, Zielsprache, „Diesen Chat übersetzen“ (für
   den Chat, der im Telegram-Tab offen ist), Sprachen, die nie übersetzt
   werden, Reihenfolge der Übersetzungsdienste und „Cache leeren“.
5. Bei Problemen: **F12** → Reiter **Konsole**, dort stehen Meldungen mit
   `[TG OnlyTranslate]`.
