import { UnknownCurrencyError, minorUnitsOf } from './iso-4217.js';

describe('minorUnitsOf', () => {
  it.each([
    ['EUR', 2],
    ['PLN', 2],
    ['IDR', 2],
    ['HUF', 2],
    ['JPY', 0],
    ['ISK', 0],
    ['XDR', 2],
  ])('%s has %i minor units', (code, minorUnits) => {
    expect(minorUnitsOf(code)).toBe(minorUnits);
  });

  it('throws a named error for a currency missing from the table', () => {
    expect(() => minorUnitsOf('XYZ')).toThrow(UnknownCurrencyError);
    expect(() => minorUnitsOf('XYZ')).toThrow(/XYZ/);
  });
});
