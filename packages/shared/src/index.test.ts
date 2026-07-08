import { describe, expect, it } from 'vitest';
import { isConversationStatus } from './index.js';

describe('isConversationStatus', () => {
  it('acepta estados válidos', () => {
    expect(isConversationStatus('ACTIVE')).toBe(true);
    expect(isConversationStatus('HANDED_OFF')).toBe(true);
  });

  it('rechaza valores inválidos', () => {
    expect(isConversationStatus('PENDING')).toBe(false);
    expect(isConversationStatus('')).toBe(false);
  });
});
