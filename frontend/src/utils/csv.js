// CSV files for every export in the app. Text is quoted, and text a spreadsheet would run as a
// formula (a bank description starting with "=", say) is made plain; numbers are left as numbers.

const FORMULA_START = /^\s*[=+\-@\t\r]/;

export function csvCell(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  const text = String(value);
  return `"${(FORMULA_START.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
}

export const toCsv = (headers, rows) => [headers, ...rows].map(row => row.map(csvCell).join(',')).join('\r\n');

/** "Lisbon Trip / 2026" → "lisbon-trip-2026"; accents and other scripts are kept. */
export const fileSlug = (text) => String(text ?? '').toLowerCase()
  .replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 80);

export function downloadCsv(name, headers, rows) {
  // The byte order mark makes Excel read £ signs and accents correctly.
  const blob = new Blob(['\uFEFF', toCsv(headers, rows)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
