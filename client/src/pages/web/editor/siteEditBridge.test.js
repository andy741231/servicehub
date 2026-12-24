// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { isBlank } from '../../../site/fields.jsx';
import { optionalChipLabel } from './siteEditBridge.jsx';

// ─── Empty optional fields become editor chips (UX plan 2.5) ──────────
describe('optional field chips', () => {
  it('treats markup-only and whitespace values as empty', () => {
    expect(isBlank('')).toBe(true);
    expect(isBlank(undefined)).toBe(true);
    expect(isBlank('<p><br></p>')).toBe(true);
    expect(isBlank(' &nbsp; ')).toBe(true);
    expect(isBlank('<p>Hi</p>')).toBe(false);
  });
  it('labels the chip from the placeholder, without "(optional)"', () => {
    expect(optionalChipLabel('Button (optional)', 'Button')).toBe('Button');
    expect(optionalChipLabel('Hero subtitle', 'Text')).toBe('Hero subtitle');
    expect(optionalChipLabel('', 'Button')).toBe('Button');
    expect(optionalChipLabel('slide text (optional)', 'Text')).toBe('Slide text');
  });
});
