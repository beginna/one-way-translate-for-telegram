import { defineConfig } from 'wxt';

// WXT configuration: https://wxt.dev/api/config.html
export default defineConfig({
  srcDir: 'src',
  // Manifest V3 for both Chrome and Firefox (WXT would use MV2 for Firefox otherwise).
  manifestVersion: 3,
  manifest: ({ browser }) => ({
    // Chrome shows this long name as the store title; short_name is used where space is tight.
    // Firefox keeps the short name (its store limits names to 50 characters).
    name: browser === 'firefox' ? '__MSG_extName__' : '__MSG_extStoreName__',
    ...(browser !== 'firefox' && { short_name: '__MSG_extName__' }),
    description: '__MSG_extDescription__',
    default_locale: 'en',
    // Minimal permissions: settings/cache storage only.
    permissions: ['storage'],
    host_permissions: [
      'https://web.telegram.org/*',
      // Google Translate (free gtx endpoint)
      'https://translate.googleapis.com/*',
    ],
    action: {
      default_title: '__MSG_extName__',
    },
    // Firefox-only settings (Chrome would warn about an unknown key).
    ...(browser === 'firefox' && {
      browser_specific_settings: {
        gecko: {
          id: 'tg-one-way-translate@beginna.github.io',
          // Firefox 140+ shows its built-in data consent dialog for the fields below.
          strict_min_version: '140.0',
          // Message text is sent to the selected translation service.
          data_collection_permissions: {
            required: ['websiteContent', 'personalCommunications'],
          },
        },
        gecko_android: {
          strict_min_version: '142.0',
        },
      },
    }),
  }),
});
