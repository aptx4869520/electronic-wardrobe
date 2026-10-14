import type { DatabaseError } from "pg";
import { RepositoryValidationError } from "@/lib/errors/repository-error";

// Keyset pagination over (created_at desc, id desc), shared by workspace-scoped repositories.
// The cursor carries the database's microsecond-precision created_at text, because JS Dates keep
// only milliseconds and would skip or repeat rows when timestamps differ below a millisecond.

export const DEFAULT_PAGE_SIZE = 24;
export const MAX_PAGE_SIZE = 100;

// Select-list expression producing the exact UTC text the cursor stores. `alias` is the table alias.
export const exactCreatedAtSql = (alias: string) =>
  `to_char(${alias}.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;

export interface PageCursor {
  readonly createdAt: string;
  readonly id: string;
}

const CURSOR_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/;

export function encodePageCursor(createdAtExact: string, id: string): string {
  return Buffer.from(JSON.stringify([createdAtExact, id])).toString("base64url");
}

export function decodePageCursor(value: string): PageCursor {
  try {
    const parsed: unknown = JSON.parse(Buffer.from(value, "base64url").toString("utf8"));
    if (
      Array.isArray(parsed)
      && parsed.length === 2
      && typeof parsed[0] === "string"
      && CURSOR_TIMESTAMP.test(parsed[0])
      && typeof parsed[1] === "string"
      && parsed[1].trim() !== ""
    ) {
      return { createdAt: parsed[0], id: parsed[1] };
    }
  } catch {
    // Fall through to the validation error below.
  }
  throw new RepositoryValidationError("Invalid page cursor");
}

export function pageSize(limit: number | undefined): number {
  if (limit === undefined) return DEFAULT_PAGE_SIZE;
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_PAGE_SIZE) {
    throw new RepositoryValidationError(`Page size must be an integer from 1 to ${MAX_PAGE_SIZE}`);
  }
  return limit;
}

// PostgreSQL error classes for rejected input: check/not-null violations, bad text
// representation, and values too long for a column.
const VALIDATION_CODES = new Set(["23514", "23502", "22P02", "22001"]);
export const FOREIGN_KEY_VIOLATION = "23503";

export function isDatabaseError(error: unknown): error is DatabaseError {
  return typeof error === "object" && error !== null && typeof (error as DatabaseError).code === "string";
}

export function isValidationDatabaseError(error: unknown): boolean {
  return isDatabaseError(error) && error.code !== undefined && VALIDATION_CODES.has(error.code);
}
