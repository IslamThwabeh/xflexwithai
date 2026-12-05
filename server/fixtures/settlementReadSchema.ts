import { readFileSync } from "node:fs";
// Read-only legacy fixture support uses the exact new table/view definitions.
// Approval mutation/trigger coverage uses the complete151 migration separately.
const migration = readFileSync(
  new URL(
    "../../database/migrations/151_order_settlements.sql",
    import.meta.url
  ),
  "utf8"
);
export const settlementReadSchema = [
  migration.match(/CREATE TABLE order_settlements \([\s\S]*?\n\);/)![0],
  migration.match(
    /CREATE VIEW order_fulfillment_authorizations AS[\s\S]*?;/
  )![0],
].join("\n");
