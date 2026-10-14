import "server-only";
import { Pool } from "pg";
import { parseDatabaseConfig } from "@/lib/server/database/config";
import { DatabaseNotConfiguredError } from "@/lib/server/database/errors";
import {
  createTransactionRunner,
  type SqlTransaction,
} from "@/lib/server/database/transaction";

let pool: Pool | undefined;

function getPool(): Pool {
  const result = parseDatabaseConfig();
  if (!result.configured) throw new DatabaseNotConfiguredError();

  pool ??= new Pool({
    connectionString: result.config.connectionString,
    ssl: result.config.ssl,
    max: 1,
    connectionTimeoutMillis: 5_000,
    idleTimeoutMillis: 10_000,
    allowExitOnIdle: true,
    application_name: "electronic-wardrobe-web",
  });

  return pool;
}

export const runPostgresTransaction = createTransactionRunner(async () => {
  const client = await getPool().connect();
  return client as unknown as SqlTransaction & { release(destroy?: boolean): void };
});
