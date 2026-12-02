import { readFileSync } from 'node:fs';
import { ZodError } from 'zod';
import { NbpApiError, NbpClient } from './nbp.client.js';

const recordedTables: unknown = JSON.parse(
  readFileSync(
    new URL(
      '../../test/fixtures/nbp-tables-a-2026-11-26--2026-12-01.json',
      import.meta.url,
    ),
    'utf8',
  ),
);

const window = {
  from: Temporal.PlainDate.from('2026-11-26'),
  to: Temporal.PlainDate.from('2026-12-01'),
};

function respondWith(body: unknown, status = 200) {
  const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
    new Response(typeof body === 'string' ? body : JSON.stringify(body), {
      status,
    }),
  );
  return fetchMock;
}

describe('NbpClient.fetchTablesA', () => {
  const client = new NbpClient();

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('requests table A for the date window as JSON', async () => {
    const fetchMock = respondWith(recordedTables);

    await client.fetchTablesA(window);

    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.nbp.pl/api/exchangerates/tables/A/2026-11-26/2026-12-01/?format=json',
      expect.objectContaining({
        redirect: 'error',
        signal: expect.any(AbortSignal),
      }),
    );
  });

  it('parses every table in a recorded response', async () => {
    respondWith(recordedTables);

    const tables = await client.fetchTablesA(window);

    expect(tables.map((table) => table.no)).toEqual([
      '230/A/NBP/2026',
      '231/A/NBP/2026',
      '232/A/NBP/2026',
      '233/A/NBP/2026',
    ]);
    expect(tables[0]?.rates).toHaveLength(32);
  });

  it('keeps mid rates as exact decimal strings, including 8 decimal places', async () => {
    respondWith(recordedTables);

    const [firstTable] = await client.fetchTablesA(window);
    const midOf = (code: string) =>
      firstTable?.rates.find((rate) => rate.code === code)?.mid;

    expect(midOf('USD')).toBe('4.0835');
    expect(midOf('IDR')).toBe('0.00022265');
  });

  it('treats 404 (no table in the window) as an empty result', async () => {
    respondWith('404 NotFound - Not Found - Brak danych', 404);

    await expect(client.fetchTablesA(window)).resolves.toEqual([]);
  });

  it('throws NbpApiError with the status on other HTTP errors', async () => {
    respondWith('400 BadRequest - Błędny zakres dat', 400);

    await expect(client.fetchTablesA(window)).rejects.toMatchObject({
      name: NbpApiError.name,
      status: 400,
    });
  });

  it('rejects a mid rate with more than 8 decimal places', async () => {
    respondWith([
      {
        table: 'A',
        no: '1/A/NBP/2026',
        effectiveDate: '2026-01-02',
        rates: [{ currency: 'test', code: 'TST', mid: 0.123456789 }],
      },
    ]);

    await expect(client.fetchTablesA(window)).rejects.toBeInstanceOf(ZodError);
  });

  it('rejects a payload that is not a list of A tables', async () => {
    respondWith([
      {
        table: 'B',
        no: '1/B/NBP/2026',
        effectiveDate: '2026-01-07',
        rates: [],
      },
    ]);

    await expect(client.fetchTablesA(window)).rejects.toBeInstanceOf(ZodError);
  });
});
