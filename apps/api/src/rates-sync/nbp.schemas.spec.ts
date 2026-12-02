import { nbpTableSchema } from './nbp.schemas.js';

const validTable = {
  table: 'A',
  no: '233/A/NBP/2026',
  effectiveDate: '2026-12-01',
  rates: [{ currency: 'euro', code: 'EUR', mid: 4.4522 }],
};

describe('nbpTableSchema', () => {
  it('accepts a current table', () => {
    expect(nbpTableSchema.parse(validTable).rates).toEqual([
      { currency: 'euro', code: 'EUR', mid: '4.4522' },
    ]);
  });

  it('accepts table numbers without zero padding', () => {
    expect(() =>
      nbpTableSchema.parse({ ...validTable, no: '1/A/NBP/2010' }),
    ).not.toThrow();
  });

  it('reads rates published before 2005, named by country instead of currency', () => {
    const table = nbpTableSchema.parse({
      ...validTable,
      no: '1/A/NBP/2002',
      effectiveDate: '2002-01-02',
      rates: [{ country: 'Austria', symbol: '786', code: 'ATS', mid: 0.258 }],
    });

    expect(table.rates).toEqual([
      { currency: 'Austria', code: 'ATS', mid: '0.258' },
    ]);
  });

  it.each([
    ['a table number in an unexpected format', { no: '<b>1</b>' }],
    [
      'a currency name longer than 100 characters',
      { rates: [{ currency: 'x'.repeat(101), code: 'EUR', mid: 4.4522 }] },
    ],
    [
      'a lowercase currency code',
      { rates: [{ currency: 'euro', code: 'eur', mid: 4.4522 }] },
    ],
    [
      'a mid rate in exponent notation',
      { rates: [{ currency: 'euro', code: 'EUR', mid: 1e-7 }] },
    ],
    ['a table without rates', { rates: [] }],
  ])('rejects %s', (_description, override) => {
    expect(
      nbpTableSchema.safeParse({ ...validTable, ...override }).success,
    ).toBe(false);
  });
});
