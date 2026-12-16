import { readFileSync } from 'node:fs';

const tokens = readFileSync('src/assets/scss/_colors.scss', 'utf8');

function token(name: string) {
  const value = tokens.match(new RegExp(`\\$${name}: (#[0-9a-f]{6});`))?.[1];

  if (!value) {
    throw new Error(`Missing color token: ${name}`);
  }

  return value;
}

function luminance(hex: string) {
  const channels = [1, 3, 5].map((offset) => {
    const value = parseInt(hex.slice(offset, offset + 2), 16) / 255;

    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });

  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

function contrast(foreground: string, background: string) {
  const values = [luminance(foreground), luminance(background)];

  return (Math.max(...values) + 0.05) / (Math.min(...values) + 0.05);
}

describe('primary accent palette', () => {
  it('defines #ce443c as the only accent and drops the older reds and alert', () => {
    expect(token('red-action')).toBe('#ce443c');
    expect(tokens).not.toMatch(/\$red-1:|\$red-soft:|\$rating-icon:|\$alert:/);
  });

  it('uses white text on the accent fill for primary actions', () => {
    expect(
      contrast(token('white'), token('red-action'))
    ).toBeGreaterThanOrEqual(4.5);
  });

  it.each(['black', 'grey-3'])(
    'keeps accent outlines, icons and indicators at 3:1 on %s',
    (surface) => {
      expect(
        contrast(token('red-action'), token(surface))
      ).toBeGreaterThanOrEqual(3);
    }
  );

  it.each(['grey-3', 'black'])(
    'keeps the secondary accent text at 4.5:1 on %s',
    (surface) => {
      expect(
        contrast(token('red-text'), token(surface))
      ).toBeGreaterThanOrEqual(4.5);
    }
  );

  it('keeps the shared control border at 3:1 on the dark field', () => {
    expect(
      contrast(token('control-border'), token('grey-3'))
    ).toBeGreaterThanOrEqual(3);
  });
});
