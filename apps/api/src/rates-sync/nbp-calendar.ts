export const NBP_TIME_ZONE = 'Europe/Warsaw';
export const NBP_TABLE_A_FIRST_DATE = Temporal.PlainDate.from('2002-01-02');
export const NBP_MAX_DAYS_PER_REQUEST = 93;

export interface DateWindow {
  from: Temporal.PlainDate;
  to: Temporal.PlainDate;
}

export function todayInWarsaw(): Temporal.PlainDate {
  return Temporal.Now.plainDateISO(NBP_TIME_ZONE);
}

function earlierOf(
  a: Temporal.PlainDate,
  b: Temporal.PlainDate,
): Temporal.PlainDate {
  return Temporal.PlainDate.compare(a, b) <= 0 ? a : b;
}

export function splitIntoNbpWindows(
  from: Temporal.PlainDate,
  to: Temporal.PlainDate,
): DateWindow[] {
  const windows: DateWindow[] = [];
  let start = from;
  while (Temporal.PlainDate.compare(start, to) <= 0) {
    const end = earlierOf(
      start.add({ days: NBP_MAX_DAYS_PER_REQUEST - 1 }),
      to,
    );
    windows.push({ from: start, to: end });
    start = end.add({ days: 1 });
  }
  return windows;
}
