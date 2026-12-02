-- AlterTable
ALTER TABLE "currencies" ADD COLUMN     "minor_units" SMALLINT NOT NULL;

-- Seed the base currency
INSERT INTO "currencies" ("code", "name", "minor_units") VALUES ('PLN', 'złoty polski', 2);
