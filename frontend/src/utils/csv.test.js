import { afterEach, describe, expect, it, vi } from 'vitest';
import { csvCell, downloadCsv, fileSlug, toCsv } from './csv';

describe('csvCell', () => {
  it('quotes text and leaves numbers as numbers', () => {
    expect(csvCell('Fish, "fresh"')).toBe('"Fish, ""fresh"""');
    expect(csvCell(-12.5)).toBe('-12.5');
    expect(csvCell(0)).toBe('0');
    expect(csvCell(null)).toBe('');
    expect(csvCell(NaN)).toBe('');
  });

  it.each(['=1+1', '+44 7700', '-refund', '@SUM(A1)', '\t=1', ' =1'])('stops %j running as a formula', (text) => {
    expect(csvCell(text)).toBe(`"'${text}"`);
  });
});

it('toCsv puts the headers first', () => {
  expect(toCsv(['A', 'B'], [['x', 1], [null, 2]])).toBe('"A","B"\r\n"x",1\r\n,2');
});

it('fileSlug makes a safe file name', () => {
  expect(fileSlug('São Paulo / Río 2026!')).toBe('são-paulo-río-2026');
  expect(fileSlug('../..')).toBe('');
});

describe('downloadCsv', () => {
  afterEach(() => vi.restoreAllMocks());

  it('downloads a UTF-8 file that Excel reads correctly', async () => {
    let blob;
    URL.createObjectURL = vi.fn((b) => { blob = b; return 'blob:x'; });
    URL.revokeObjectURL = vi.fn();
    let name;
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function click() { name = this.download; });
    downloadCsv('summary', ['£'], [[1]]);
    expect(name).toBe('summary.csv');
    const bytes = await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve([...new Uint8Array(reader.result)]);
      reader.readAsArrayBuffer(blob);
    });
    expect(bytes.slice(0, 3)).toEqual([0xEF, 0xBB, 0xBF]);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:x');
  });
});
