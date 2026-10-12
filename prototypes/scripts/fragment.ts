// The page without its document skeleton, for a host that adds the skeleton itself.
/** Scripts and styles stay untouched; only the skeleton tags around them go. */
export function fragment(html: string): string {
  const kept: string[] = [];
  const protectedText = html.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, (block) => {
    kept.push(block);
    return `\u0000${kept.length - 1}\u0000`;
  });
  const stripped = protectedText
    .replace(/<!doctype[^>]*>/i, '')
    .replace(/<\/?html\b[^>]*>/gi, '')
    .replace(/<\/?head\b[^>]*>/gi, '')
    .replace(/<\/?body\b[^>]*>/gi, '')
    .replace(/<meta\s+charset[^>]*>/gi, '')
    .replace(/<meta\s+name="viewport"[^>]*>/gi, '');
  return `${stripped.replace(/\u0000(\d+)\u0000/g, (_, index: string) => kept[Number(index)] ?? '').trim()}\n`;
}
