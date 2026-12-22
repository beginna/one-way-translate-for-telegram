# Build instructions (for reviewers)

The extension is built with [WXT](https://wxt.dev) (Vite) and TypeScript. The build bundles and minifies
the TypeScript sources in `src/` into the files of the extension; nothing else is generated or downloaded.

## Environment

- Node.js 22 (tested with 22.23.5) and npm 11 (tested with 11.21.3)
- Any Linux, macOS or Windows machine; no other tools are needed

## Steps

```sh
npm install        # installs the exact versions from package-lock.json
npm run zip:firefox   # builds the Firefox extension and writes the zip to .output/
```

The Firefox build is written to `.output/firefox-mv3/` and the uploadable archive to
`.output/tg-one-way-translate-<version>-firefox.zip`. For Chrome, use `npm run zip`.

## Checks

```sh
npm run compile    # type check
npm test           # unit tests
```

## Notes

- No third-party code is bundled into the extension at runtime; the only runtime dependency is the
  browser's WebExtension API (`wxt` is a build tool).
- Text is sent only to `translate.googleapis.com` (host permission) after the user agrees on the options page.
