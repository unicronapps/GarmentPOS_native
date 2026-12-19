const REPLACEMENTS: Array<[RegExp, string]> = [
  [/₹/g, 'Rs.'],
  [/[‘’]/g, "'"],
  [/[“”]/g, '"'],
  [/[–—]/g, '-'],
  [/[·•]/g, '-'],
  [/×/g, 'x'],
  [/\s+/g, ' '],
];

/** Printers only have basic letters built in, so anything else becomes "?". */
export function toPrintable(text: string): string {
  let result = text;
  for (const [pattern, replacement] of REPLACEMENTS) {
    result = result.replace(pattern, replacement);
  }
  return result
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7e]/g, '?')
    .trim();
}

export function toBytes(text: string): number[] {
  return Array.from(text, char => char.charCodeAt(0));
}

/** Breaks text between words, or inside a word that is longer than the line. */
export function wrapText(text: string, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of toPrintable(text).split(' ')) {
    let rest = word;
    if (line && line.length + 1 + rest.length > width) {
      lines.push(line);
      line = '';
    }
    while (rest.length > width) {
      lines.push(rest.slice(0, width));
      rest = rest.slice(width);
    }
    line = line ? `${line} ${rest}` : rest;
  }
  if (line) {
    lines.push(line);
  }
  return lines;
}

/** Puts one text at each edge; the left one moves up when both do not fit. */
export function spread(left: string, right: string, width: number): string[] {
  const start = toPrintable(left);
  const end = toPrintable(right);
  if (start.length + 1 + end.length <= width) {
    return [start + end.padStart(width - start.length)];
  }
  return [...wrapText(start, width), end.padStart(width)];
}
