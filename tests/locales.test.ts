import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(__dirname, '..');
const load = (lang: string) =>
  JSON.parse(readFileSync(join(root, 'public/_locales', lang, 'messages.json'), 'utf-8')) as Record<string, { message: string }>;

describe('locales', () => {
  const en = load('en');
  const de = load('de');

  it('English and German have the same keys', () => {
    expect(Object.keys(de).sort()).toEqual(Object.keys(en).sort());
  });

  it('has no empty texts', () => {
    for (const messages of [en, de]) {
      for (const [key, value] of Object.entries(messages)) expect(value.message.trim(), key).not.toBe('');
    }
  });

  it('every text used by the settings page exists', () => {
    const html = readFileSync(join(root, 'src/entrypoints/options/index.html'), 'utf-8');
    const code = readFileSync(join(root, 'src/entrypoints/options/main.ts'), 'utf-8');
    const used = [
      ...html.matchAll(/data-i18n="(\w+)"/g),
      ...code.matchAll(/\bt\('(\w+)'/g),
    ].map((match) => match[1]!);
    for (const key of used) expect(en[key], key).toBeDefined();
  });

  it('has both locale folders only', () => {
    expect(readdirSync(join(root, 'public/_locales')).sort()).toEqual(['de', 'en']);
  });
});
