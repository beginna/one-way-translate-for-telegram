// The toolbar button opens this (invisible) page, which immediately opens the
// settings page in a tab and closes itself. A popup reacts reliably in Firefox,
// where a plain button click was sometimes swallowed.
void browser.runtime.openOptionsPage().finally(() => window.close());
