# TG Onlytranslate

A browser extension for **Chrome** and **Firefox** that automatically translates
[Telegram Web](https://web.telegram.org) into your preferred language: messages,
media captions, channel names and channel descriptions. Every message is
translated on its own, so chats that mix several languages work too.

> **Status:** early development (milestone 1 of 7: project setup). The extension
> loads, but does not translate yet.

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
    popup/             # settings popup (toolbar button)
  utils/               # shared helpers (later: adapters, providers, cache)
public/
  _locales/en|de/      # UI texts (English default, German)
  icon/                # extension icons
tests/                 # unit tests
wxt.config.ts          # WXT config, manifest and permissions
```

## Permissions

- `storage`: save your settings and the translation cache
- `https://web.telegram.org/*`: read and translate the chat contents

No tracking, no analytics.

## License

[MIT](LICENSE)

---

## Auf Deutsch

### Was ist das?

TG Onlytranslate übersetzt Telegram Web automatisch in deine Wunschsprache.
Der aktuelle Stand ist Meilenstein 1: Die Erweiterung lässt sich laden, übersetzt
aber noch nichts.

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
   Symbolleiste → Zahnrad bei TG Onlytranslate → **„Immer auf web.telegram.org
   erlauben“**.
5. Temporäre Add-ons verschwinden, wenn Firefox geschlossen wird. Danach die
   Schritte einfach wiederholen.

### Testen, ob es läuft

1. `https://web.telegram.org/a/` öffnen und anmelden.
2. Entwicklertools öffnen (**F12**) → Reiter **Konsole**.
3. Dort steht: `[TG Onlytranslate] active (client: a, version 0.1.0)`.
4. Das Symbol der Erweiterung in der Symbolleiste anklicken: Das Popup zeigt
   Name und Version (auf Deutsch, wenn dein Browser auf Deutsch steht).
