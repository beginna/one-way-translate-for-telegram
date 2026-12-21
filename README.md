# TG OnlyTranslate

A browser extension for **Chrome** and **Firefox** that automatically translates
[Telegram Web](https://web.telegram.org) into your preferred language: messages,
media captions, channel names and channel descriptions. Every message is
translated on its own, so chats that mix several languages work too.

> **Status:** early development (milestone 6 of 7). Messages and captions in
> Telegram Web A (`/a/`) and Web K (`/k/`) are translated with Google Translate,
> Microsoft Translator or the browser's own translator (Chrome only), with
> automatic fallback to the next service, rate limiting and a persistent cache.
> A click on the extension button opens the settings page in a tab.

*Deutsche Anleitung weiter unten: [Auf Deutsch](#auf-deutsch).*

## Planned features

- Works with both web clients, `web.telegram.org/a/` and `web.telegram.org/k/`
- Replaces the original text with the translation; a small toggle icon switches back
- Keeps formatting, links, mentions, hashtags, emojis and line breaks
- Free translation services without API key: Google Translate, Microsoft
  Translator, and the browser's built-in on-device Translator API (where available)
- Automatic fallback to the next service, batching, rate limiting and a cache
- "Never translate" languages, per-chat on/off switch, English and German UI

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
    content.ts         # content script: runs inside web.telegram.org
    options/           # settings page (opens in a tab)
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

No tracking, no analytics.

## License

[MIT](LICENSE)

---

## Auf Deutsch

### Was ist das?

TG OnlyTranslate übersetzt Telegram Web automatisch in deine Wunschsprache.
Aktueller Stand: Meilenstein 6 (inkl. Kanalnamen und Beschreibungen mit Original als Tooltip). In Telegram Web A (`/a/`) und Web K (`/k/`) werden Nachrichten und
Bildunterschriften mit Google Translate, Microsoft Translator oder dem eingebauten Übersetzer des
Browsers (nur Chrome-basiert) übersetzt. Fällt ein Dienst aus, wird automatisch der nächste in der
Reihenfolge der Einstellungsseite genutzt. Übersetzungen werden zwischengespeichert (Einstellungsseite:
„Cache leeren“).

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
