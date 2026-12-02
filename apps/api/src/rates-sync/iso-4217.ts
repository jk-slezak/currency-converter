const CURRENCIES_WITHOUT_MINOR_UNITS = [
  'BEF',
  'CLP',
  'ESP',
  'GRD',
  'ISK',
  'ITL',
  'JPY',
  'KRW',
  'LUF',
  'PTE',
] as const;

const CURRENCIES_WITH_TWO_MINOR_UNITS = [
  'ATS',
  'AUD',
  'BGN',
  'BRL',
  'CAD',
  'CHF',
  'CNY',
  'CYP',
  'CZK',
  'DKK',
  'EEK',
  'EUR',
  'FIM',
  'FRF',
  'GBP',
  'HKD',
  'HRK',
  'HUF',
  'IDR',
  'IEP',
  'ILS',
  'INR',
  'LTL',
  'LVL',
  'MTL',
  'MXN',
  'MYR',
  'NLG',
  'NOK',
  'NZD',
  'PHP',
  'PLN',
  'RON',
  'RUB',
  'SEK',
  'SGD',
  'SIT',
  'SKK',
  'THB',
  'TRY',
  'UAH',
  'USD',
  'XDR',
  'ZAR',
] as const;

export const ISO_4217_MINOR_UNITS: ReadonlyMap<string, number> = new Map([
  ...CURRENCIES_WITHOUT_MINOR_UNITS.map((code) => [code, 0] as const),
  ...CURRENCIES_WITH_TWO_MINOR_UNITS.map((code) => [code, 2] as const),
]);

export class UnknownCurrencyError extends Error {
  constructor(readonly code: string) {
    super(
      `Currency ${code} has no ISO 4217 minor units entry; add it to ISO_4217_MINOR_UNITS`,
    );
    this.name = 'UnknownCurrencyError';
  }
}

export function minorUnitsOf(code: string): number {
  const minorUnits = ISO_4217_MINOR_UNITS.get(code);
  if (minorUnits === undefined) {
    throw new UnknownCurrencyError(code);
  }
  return minorUnits;
}
