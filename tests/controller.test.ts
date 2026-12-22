// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { webKAdapter } from '@/content/adapters/web-k';
import { TranslationController } from '@/content/controller';
import type { ExtensionMessage, TranslateItemResult } from '@/utils/messages';
import { DEFAULT_SETTINGS, settingsItem } from '@/utils/settings';

/** Stands in for the browser: everything that is visible counts as "on screen". */
class FakeIntersectionObserver {
  constructor(private readonly callback: (entries: Array<{ target: Element; isIntersecting: boolean }>) => void) {}
  observe(target: Element) {
    queueMicrotask(() => this.callback([{ target, isIntersecting: true }]));
  }
  unobserve() {}
  disconnect() {}
}
class FakeResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

const PAGE = `
  <div class="chat-info"><span class="peer-title">Тестовий корпус</span></div>
  <div class="bubble is-in" id="in"><div class="bubble-content"><div class="message">Привіт усім, це новина</div></div></div>
  <div class="bubble is-out" id="out"><div class="bubble-content"><div class="message">Мій власний текст</div></div></div>`;

const sent: ExtensionMessage[] = [];

function respond(message: ExtensionMessage): { results: TranslateItemResult[] } {
  if (message.type !== 'translate') throw new Error('unexpected message');
  return {
    results: message.items.map((item) =>
      item.markup.includes('Привіт')
        ? { status: 'translated', markup: 'Hello everyone, this is news', provider: 'google' }
        : item.markup.includes('Тестовий')
          ? { status: 'translated', markup: 'Third Corps', provider: 'google' }
          : { status: 'skipped', reason: 'unchanged' },
    ),
  };
}

async function settle(): Promise<void> {
  for (let i = 0; i < 6; i++) await new Promise((resolve) => setTimeout(resolve, 60));
}

describe('TranslationController', () => {
  let controller: TranslationController;

  beforeEach(async () => {
    fakeBrowser.reset();
    vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
    vi.stubGlobal('ResizeObserver', FakeResizeObserver);
    vi.spyOn(fakeBrowser.i18n, 'getMessage').mockImplementation(((key: string) => key) as never);
    document.body.innerHTML = PAGE;
    sent.length = 0;
    vi.spyOn(fakeBrowser.runtime, 'sendMessage').mockImplementation((async (message: ExtensionMessage) => {
      sent.push(message);
      return respond(message);
    }) as never);
    await settingsItem.setValue({ ...DEFAULT_SETTINGS, targetLanguage: 'en', consent: true });
  });

  afterEach(() => {
    controller.stop();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('translates incoming messages, leaves own messages and keeps chat names original', async () => {
    controller = new TranslationController(webKAdapter);
    await controller.start();
    await settle();

    const incoming = document.querySelector('#in .message')!;
    expect(incoming.textContent).toBe('Hello everyone, this is news');
    expect(incoming.getAttribute('data-tgot-state')).toBe('translated');
    expect(document.querySelector('#out .message')!.textContent).toBe('Мій власний текст');

    const name = document.querySelector('.chat-info .peer-title') as HTMLElement;
    expect(name.textContent).toBe('Тестовий корпус');
    expect(name.title).toBe('Third Corps');
  });

  it('switches between translation and original with the toggle icon', async () => {
    controller = new TranslationController(webKAdapter);
    await controller.start();
    await settle();
    const toggle = document.querySelector<HTMLElement>('#in .tgot-toggle')!;
    expect(toggle).toBeTruthy();
    toggle.click();
    expect(document.querySelector('#in .message')!.textContent).toBe('Привіт усім, це новина');
    toggle.click();
    expect(document.querySelector('#in .message')!.textContent).toBe('Hello everyone, this is news');
  });

  it('translates again when Telegram changes the text', async () => {
    controller = new TranslationController(webKAdapter);
    await controller.start();
    await settle();
    const incoming = document.querySelector('#in .message')!;
    incoming.firstChild!.textContent = 'Привіт усім, нова версія';
    await settle();
    expect(sent.filter((m) => m.type === 'translate').length).toBeGreaterThan(1);
  });

  it('does nothing while translation is switched off', async () => {
    await settingsItem.setValue({ ...DEFAULT_SETTINGS, enabled: false });
    controller = new TranslationController(webKAdapter);
    await controller.start();
    await settle();
    expect(document.querySelector('#in .message')!.textContent).toBe('Привіт усім, це новина');
  });

  it('sends nothing and keeps the original until the user has agreed', async () => {
    await settingsItem.setValue({ ...DEFAULT_SETTINGS, targetLanguage: 'en' });
    controller = new TranslationController(webKAdapter);
    await controller.start();
    await settle();
    expect(sent.filter((m) => m.type === 'translate')).toHaveLength(0);
    expect(document.querySelector('#in .message')!.textContent).toBe('Привіт усім, це новина');
  });

  it('translates after the user agrees and goes back to the original when the agreement is withdrawn', async () => {
    await settingsItem.setValue({ ...DEFAULT_SETTINGS, targetLanguage: 'en' });
    controller = new TranslationController(webKAdapter);
    await controller.start();
    await settle();
    await settingsItem.setValue({ ...DEFAULT_SETTINGS, targetLanguage: 'en', consent: true });
    await settle();
    expect(document.querySelector('#in .message')!.textContent).not.toBe('Привіт усім, це новина');
    await settingsItem.setValue({ ...DEFAULT_SETTINGS, targetLanguage: 'en', consent: false });
    await settle();
    expect(document.querySelector('#in .message')!.textContent).toBe('Привіт усім, це новина');
  });
});
