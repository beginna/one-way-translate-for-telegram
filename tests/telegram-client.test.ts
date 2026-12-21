import { describe, expect, it } from 'vitest';
import { detectTelegramClient } from '@/utils/telegram-client';

describe('detectTelegramClient', () => {
  it('detects Telegram Web A', () => {
    expect(detectTelegramClient('/a/')).toBe('a');
    expect(detectTelegramClient('/a')).toBe('a');
  });

  it('detects Telegram Web K', () => {
    expect(detectTelegramClient('/k/')).toBe('k');
  });

  it('returns null for other paths', () => {
    expect(detectTelegramClient('/')).toBeNull();
    expect(detectTelegramClient('/about')).toBeNull();
    expect(detectTelegramClient('/apps')).toBeNull();
  });
});
