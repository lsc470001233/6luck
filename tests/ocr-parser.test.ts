import { describe, expect, it } from 'vitest';
import { parseOcrResponse } from '../src/server/services/ocr';

describe('OCR response parser', () => {
  it('parses fenced JSON with string numbers and 5-digit issue', () => {
    const raw = [
      '```json',
      JSON.stringify({
        issue: '26145',
        entries: [
          { type: 'single', reds: ['01', '05', '12', '18', '25', '31'], blue: '08', multiple: 2 },
          {
            type: 'dantuo',
            redDan: ['01', '05'],
            redTuo: ['12', '18', '25', '31', '33'],
            blues: ['08', '16'],
            multiple: 1,
          },
        ],
        notes: '票面清晰',
      }),
      '```',
    ].join('\n');

    const res = parseOcrResponse(raw);
    expect(res.issue).toBe('2026145');
    expect(res.entries).toHaveLength(2);
    expect(res.entries[0]).toEqual({
      type: 'single',
      reds: [1, 5, 12, 18, 25, 31],
      blue: 8,
      multiple: 2,
    });
    expect(res.entries[1]).toEqual({
      type: 'dantuo',
      redDan: [1, 5],
      redTuo: [12, 18, 25, 31, 33],
      blues: [8, 16],
      multiple: 1,
    });
    expect(res.warnings).toHaveLength(0);
  });

  it('skips invalid entries with warnings instead of crashing', () => {
    const raw = JSON.stringify({
      issue: '2026145',
      entries: [
        { type: 'single', reds: [1, 2, 3, 4, 5, 99], blue: 8, multiple: 1 },
        { type: 'single', reds: [1, 5, 12, 18, 25, 31], blue: 8, multiple: 1 },
      ],
    });
    const res = parseOcrResponse(raw);
    expect(res.entries).toHaveLength(1);
    expect(res.warnings.length).toBeGreaterThan(0);
  });

  it('repairs JSON with JS comments and trailing commas', () => {
    const raw = `{
      "issue": "2026133",
      "entries": [
        // 单式
        { "type": "single", "reds": [15, 21, 23, 26, 27, 31], "blue": 16, "multiple": 1, },
      ],
      "notes": "",
    }`;
    const res = parseOcrResponse(raw);
    expect(res.issue).toBe('2026133');
    expect(res.entries).toHaveLength(1);
  });

  it('falls back to plain-text ticket parsing when model skips JSON', () => {
    const raw = `
玩法:双色球-单式
A.15 21 23 26 27 31+16 x1
B.16 19 20 24 27 32+07 x1
C.05 11 15 16 22 32+09 x1
D.11 17 19 20 29 33+15 x1
E.08 10 22 25 26 30+13 x1
开奖期:2026133 26-11-19
`;
    const res = parseOcrResponse(raw);
    expect(res.issue).toBe('2026133');
    expect(res.entries).toHaveLength(5);
    expect(res.entries[0]).toEqual({
      type: 'single',
      reds: [15, 21, 23, 26, 27, 31],
      blue: 16,
      multiple: 1,
    });
    expect(res.entries[4]).toEqual({
      type: 'single',
      reds: [8, 10, 22, 25, 26, 30],
      blue: 13,
      multiple: 1,
    });
  });
});
