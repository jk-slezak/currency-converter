import { HttpStatus, Injectable } from '@nestjs/common';
import type { DateWindow } from './nbp-calendar.js';
import { type NbpTable, nbpTablesResponseSchema } from './nbp.schemas.js';

export const NBP_API_BASE_URL = 'https://api.nbp.pl/api';
export const NBP_REQUEST_TIMEOUT_MS = 10_000;
const MAX_ERROR_BODY_LENGTH = 200;

export class NbpApiError extends Error {
  constructor(
    readonly status: number,
    body: string,
  ) {
    super(
      `NBP API responded with HTTP ${status}: ${body.slice(0, MAX_ERROR_BODY_LENGTH)}`,
    );
    this.name = 'NbpApiError';
  }
}

@Injectable()
export class NbpClient {
  async fetchTablesA({ from, to }: DateWindow): Promise<NbpTable[]> {
    const response = await fetch(
      `${NBP_API_BASE_URL}/exchangerates/tables/A/${from.toString()}/${to.toString()}/?format=json`,
      {
        headers: { Accept: 'application/json' },
        redirect: 'error',
        signal: AbortSignal.timeout(NBP_REQUEST_TIMEOUT_MS),
      },
    );

    if (response.status === Number(HttpStatus.NOT_FOUND)) {
      return [];
    }
    if (!response.ok) {
      throw new NbpApiError(response.status, await response.text());
    }
    return nbpTablesResponseSchema.parse(await response.json());
  }
}
