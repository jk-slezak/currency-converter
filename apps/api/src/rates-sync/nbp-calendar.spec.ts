import {
  NBP_MAX_DAYS_PER_REQUEST,
  splitIntoNbpWindows,
} from './nbp-calendar.js';

const date = (iso: string) => Temporal.PlainDate.from(iso);

function asStrings(from: string, to: string) {
  return splitIntoNbpWindows(date(from), date(to)).map((window) => [
    window.from.toString(),
    window.to.toString(),
  ]);
}

describe('splitIntoNbpWindows', () => {
  it('returns a single one-day window when from equals to', () => {
    expect(asStrings('2026-12-01', '2026-12-01')).toEqual([
      ['2026-12-01', '2026-12-01'],
    ]);
  });

  it('returns no windows when from is after to', () => {
    expect(asStrings('2026-12-02', '2026-12-01')).toEqual([]);
  });

  it('keeps a range of exactly the request limit in one window', () => {
    expect(asStrings('2026-01-01', '2026-04-03')).toEqual([
      ['2026-01-01', '2026-04-03'],
    ]);
  });

  it('starts a second window the day after the first one ends', () => {
    expect(asStrings('2026-01-01', '2026-04-04')).toEqual([
      ['2026-01-01', '2026-04-03'],
      ['2026-04-04', '2026-04-04'],
    ]);
  });

  it('covers a year without gaps or overlaps, each window within the limit', () => {
    const windows = splitIntoNbpWindows(date('2025-01-01'), date('2025-12-31'));

    expect(windows[0]?.from.toString()).toBe('2025-01-01');
    expect(windows.at(-1)?.to.toString()).toBe('2025-12-31');
    for (const [index, window] of windows.entries()) {
      expect(window.from.until(window.to).days + 1).toBeLessThanOrEqual(
        NBP_MAX_DAYS_PER_REQUEST,
      );
      const next = windows[index + 1];
      if (next) {
        expect(window.to.add({ days: 1 }).equals(next.from)).toBe(true);
      }
    }
  });
});
