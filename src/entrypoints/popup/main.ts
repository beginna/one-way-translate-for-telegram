// Fill all elements that carry a data-i18n attribute with the translated
// text from _locales/<language>/messages.json (English or German).
for (const element of document.querySelectorAll<HTMLElement>('[data-i18n]')) {
  const text = browser.i18n.getMessage(element.dataset.i18n as never);
  if (text) element.textContent = text;
}
document.documentElement.lang = browser.i18n.getUILanguage();

const versionElement = document.getElementById('version');
if (versionElement) {
  versionElement.textContent = browser.i18n.getMessage('popupVersion', [
    browser.runtime.getManifest().version,
  ]);
}
