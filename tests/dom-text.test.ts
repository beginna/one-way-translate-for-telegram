// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { chatIdFromHash, webAAdapter } from '@/content/adapters/web-a';
import { keepOuterWhitespace, planTranslation, serializeText, type ApplyPlan } from '@/content/dom-text';
import { parseMarkup } from '@/translation/markup';

function messageText(html: string): Element {
  document.body.innerHTML = `
    <div class="Message message-list-item"><div class="message-content-wrapper"><div class="message-content">
      <div class="content-inner"><div class="text-content clearfix with-meta" dir="auto">${html}</div></div>
    </div></div></div>`;
  return document.querySelector('.text-content')!;
}

function apply(plan: ApplyPlan) {
  for (const [node, value] of plan.values) node.data = value;
  for (const insert of plan.inserts) insert.parent.insertBefore(document.createTextNode(insert.text), insert.before);
}

const sample =
  'Read <strong data-entity-type="MessageEntityBold">the rules</strong> by ' +
  '<a class="text-entity-link" data-entity-type="MessageEntityMention">@admin</a>' +
  '<br>Second line <img class="emoji" alt="🔥"> here' +
  '<span class="MessageMeta"><span class="message-time">12:00</span></span>';

describe('serializeText (Telegram Web A)', () => {
  it('builds markup and ignores the message time', () => {
    const root = messageText(sample);
    const { markup } = serializeText(root, webAAdapter.classify);
    expect(markup).toBe('Read <b i=0>the rules</b> by <x i=1/><x i=2/>Second line <x i=3/> here');
  });

  it('writes a translation back without touching elements', () => {
    const root = messageText(sample);
    const mention = root.querySelector('a');
    const serialized = serializeText(root, webAAdapter.classify);
    const translated = parseMarkup('Lies <b i=0>die Regeln</b> von <x i=1/><x i=2/>Zweite Zeile <x i=3/> hier')!;
    const plan = planTranslation(serialized, translated);
    expect(plan).not.toBeNull();
    apply(plan!);
    expect(root.querySelector('a')).toBe(mention);
    expect(root.querySelector('strong')!.textContent).toBe('die Regeln');
    expect(root.querySelector('a')!.textContent).toBe('@admin');
    expect(root.querySelector('.message-time')!.textContent).toBe('12:00');
    expect(root.textContent).toBe('Lies die Regeln von @adminZweite Zeile  hier12:00');
  });

  it('rejects translations with a changed structure', () => {
    const root = messageText(sample);
    const serialized = serializeText(root, webAAdapter.classify);
    expect(planTranslation(serialized, parseMarkup('Lies <x i=1/> <b i=0>die Regeln</b>')!)).toBeNull();
  });

  it('inserts text where the original had none', () => {
    const root = messageText('<strong data-entity-type="MessageEntityBold">Hello</strong>');
    const serialized = serializeText(root, webAAdapter.classify);
    const plan = planTranslation(serialized, parseMarkup('<b i=0>Hallo</b> zusammen')!);
    expect(plan?.inserts).toHaveLength(1);
    apply(plan!);
    expect(root.textContent).toBe('Hallo zusammen');
  });

  it('keeps spaces next to tags', () => {
    expect(keepOuterWhitespace(' for ', 'für')).toBe(' für ');
    expect(keepOuterWhitespace(' ', '')).toBe(' ');
    expect(keepOuterWhitespace('', ' x')).toBe(' x');
    expect(keepOuterWhitespace('', '  ')).toBe('');
  });

  it('skips own messages', () => {
    const root = messageText('Hi');
    expect(webAAdapter.isOwnMessage(root)).toBe(false);
    root.closest('.Message')!.classList.add('own');
    expect(webAAdapter.isOwnMessage(root)).toBe(true);
  });

  it('finds message texts but not link previews', () => {
    messageText('Hi');
    document.querySelector('.content-inner')!.insertAdjacentHTML(
      'beforeend',
      '<div class="WebPage"><div class="text-content">Preview</div></div>',
    );
    expect(webAAdapter.findMessageTexts(document.body)).toHaveLength(1);
  });

  it('reads the chat id from the URL', () => {
    expect(chatIdFromHash('#-1001234567')).toBe('-1001234567');
    expect(chatIdFromHash('#-1001234567_42')).toBe('-1001234567');
    expect(chatIdFromHash('#@durov')).toBe('@durov');
    expect(chatIdFromHash('')).toBeNull();
  });
});
