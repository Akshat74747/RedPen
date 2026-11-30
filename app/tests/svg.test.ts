import { describe, expect, it } from 'vitest';
import { sanitizeSvg } from '../src/core/svg';

describe('sanitizeSvg', () => {
  it('keeps plain drawing markup and adds xmlns', () => {
    const out = sanitizeSvg('```svg\n<svg viewBox="0 0 10 10"><rect width="5" height="5" fill="#2563eb"/><text x="1" y="9">Data</text></svg>\n```');
    expect(out).toContain('<rect');
    expect(out).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(out!.startsWith('<svg')).toBe(true);
  });
  it('strips scripts, handlers, links, external urls and foreign content', () => {
    const out = sanitizeSvg(
      '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(1)</script><a href="https://x.y"><text>t</text></a>' +
        '<image href="https://evil/p.png"/><rect style="fill:url(https://evil/f)" onclick=\'x()\'/><foreignObject><div>x</div></foreignObject></svg>',
    )!;
    expect(out.replace('xmlns="http://www.w3.org/2000/svg"', '')).not.toMatch(/script|onload|onclick|https?:|foreignObject|<image|<a\b/i);
    expect(out).toContain('<rect');
  });
  it('rejects non-svg and oversized output', () => {
    expect(sanitizeSvg('no figure needed')).toBeNull();
    expect(sanitizeSvg(`<svg>${'x'.repeat(30000)}</svg>`)).toBeNull();
  });
});
