import { z } from 'zod';

const MAX_CURRENCY_NAME_LENGTH = 100;
const MID_RATE_PATTERN = /^\d+(\.\d{1,8})?$/;
const TABLE_NO_PATTERN = /^\d{1,3}\/A\/NBP\/\d{4}$/;

const currencyCodeSchema = z.string().regex(/^[A-Z]{3}$/);
const currencyNameSchema = z.string().min(1).max(MAX_CURRENCY_NAME_LENGTH);
const midSchema = z
  .number()
  .positive()
  .transform(String)
  .pipe(z.string().regex(MID_RATE_PATTERN));

const nbpRateSchema = z.object({
  currency: currencyNameSchema,
  code: currencyCodeSchema,
  mid: midSchema,
});

const nbpRateBefore2005Schema = z
  .object({
    country: currencyNameSchema,
    code: currencyCodeSchema,
    mid: midSchema,
  })
  .transform(({ country, code, mid }) => ({ currency: country, code, mid }));

export const nbpTableSchema = z.object({
  table: z.literal('A'),
  no: z.string().regex(TABLE_NO_PATTERN),
  effectiveDate: z.iso.date(),
  rates: z.array(z.union([nbpRateSchema, nbpRateBefore2005Schema])).min(1),
});

export const nbpTablesResponseSchema = z.array(nbpTableSchema);

export type NbpTable = z.output<typeof nbpTableSchema>;
