import { languageFromBrowser } from '@/utils/languages';
import { TARGET_LANGUAGES, languageName } from '@/utils/language-list';
import { getSettings, settingsItem } from '@/utils/settings';

// Fill all elements that carry a data-i18n attribute with the translated
// text from _locales/<language>/messages.json (English or German).
for (const element of document.querySelectorAll<HTMLElement>('[data-i18n]')) {
  const text = browser.i18n.getMessage(element.dataset.i18n as never);
  if (text) element.textContent = text;
}
const uiLanguage = browser.i18n.getUILanguage();
document.documentElement.lang = uiLanguage;

const versionElement = document.getElementById('version');
if (versionElement) {
  versionElement.textContent = browser.i18n.getMessage('popupVersion', [browser.runtime.getManifest().version]);
}

// ---- Target language ----
const select = document.getElementById('target-language') as HTMLSelectElement;

function addOption(value: string, label: string) {
  const option = document.createElement('option');
  option.value = value;
  option.textContent = label;
  select.appendChild(option);
}

const browserLanguage = languageFromBrowser(uiLanguage);
addOption('', browser.i18n.getMessage('popupBrowserLanguage', [languageName(browserLanguage, uiLanguage)]));
TARGET_LANGUAGES.map((code) => ({ code, name: languageName(code, uiLanguage) }))
  .sort((a, b) => a.name.localeCompare(b.name, uiLanguage))
  .forEach(({ code, name }) => addOption(code, name));

const settings = await getSettings();
select.value = settings.targetLanguage;
select.addEventListener('change', async () => {
  const current = await getSettings();
  await settingsItem.setValue({ ...current, targetLanguage: select.value });
});
