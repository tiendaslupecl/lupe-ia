import { describe, expect, it } from 'vitest';
import { formatCLP } from './format';

describe('formatCLP', () => {
  it('formatea montos en pesos chilenos sin decimales', () => {
    expect(formatCLP(19990)).toContain('19.990');
  });

  it('formatea cero', () => {
    expect(formatCLP(0)).toContain('0');
  });
});
