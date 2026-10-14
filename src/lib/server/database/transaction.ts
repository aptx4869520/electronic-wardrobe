import type { QueryResult, QueryResultRow } from "pg";

export interface SqlTransaction {
  query<Row extends QueryResultRow = QueryResultRow>(
    text: string,
    values?: unknown[],
  ): Promise<QueryResult<Row>>;
}

export type TransactionRunner = <Result>(
  operation: (transaction: SqlTransaction) => Promise<Result>,
) => Promise<Result>;

interface ReleasableSqlTransaction extends SqlTransaction {
  release(destroy?: boolean): void;
}

export function createTransactionRunner(
  connect: () => Promise<ReleasableSqlTransaction>,
): TransactionRunner {
  return async <Result>(operation: (
    transaction: SqlTransaction,
  ) => Promise<Result>): Promise<Result> => {
    const client = await connect();
    let destroyClient = false;
    try {
      await client.query("begin");
      const result = await operation(client);
      await client.query("commit");
      return result;
    } catch (error) {
      try {
        await client.query("rollback");
      } catch {
        destroyClient = true;
      }
      throw error;
    } finally {
      client.release(destroyClient);
    }
  };
}
