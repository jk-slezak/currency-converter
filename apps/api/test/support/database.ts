import { BASE_CURRENCY_CODE } from '../../src/common/currency.js';
import type { PrismaService } from '../../src/prisma/prisma.service.js';

export async function resetDatabase(prisma: PrismaService): Promise<void> {
  await prisma.$executeRaw`TRUNCATE exchange_rates, rate_tables, sync_runs RESTART IDENTITY CASCADE`;
  await prisma.currency.deleteMany({
    where: { code: { not: BASE_CURRENCY_CODE } },
  });
}
