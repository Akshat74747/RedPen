// Model-drafted figures for the answer key. Defence in depth:
//  1. the UI renders them only through <img src="data:image/svg+xml,...">, where scripts never run
//     and external resources are never fetched;
//  2. this sanitiser still strips anything active or external, and rejects non-SVG or oversized output.
// Pure: no DOM.

export const MAX_SVG_CHARS = 20_000;

export function sanitizeSvg(raw: string): string | null {
  if (!raw) return null;
  let s = raw.trim();
  // Models sometimes wrap markup in a code fence.
  s = s.replace(/^```(?:svg|xml|html)?\s*/i, '').replace(/```\s*$/, '').trim();
  const start = s.search(/<svg[\s>]/i);
  const end = s.toLowerCase().lastIndexOf('</svg>');
  if (start < 0 || end < start) return null;
  s = s.slice(start, end + 6);
  if (s.length > MAX_SVG_CHARS) return null;

  s = s
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\s*(script|foreignObject|iframe|object|embed|audio|video|style|image|use|a)\b[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
    .replace(/<\s*(script|foreignObject|iframe|object|embed|audio|video|style|image|use|a)\b[^>]*\/?>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\s(?:xlink:)?href\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/url\(\s*['"]?\s*(?!#)[^)]*\)/gi, 'none')
    .replace(/javascript:/gi, '');

  if (!/xmlns=/.test(s.slice(0, 300))) s = s.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  return s;
}

export function svgDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
