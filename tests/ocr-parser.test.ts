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
});
