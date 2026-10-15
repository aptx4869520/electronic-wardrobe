import { describe, expect, it } from "vitest";
import { parseDatabaseConfig } from "@/lib/server/database/config";

describe("parseDatabaseConfig", () => {
  it("reports a missing connection string without throwing", () => {
    expect(parseDatabaseConfig({ DATABASE_URL: undefined })).toEqual({
      configured: false,
      reason: "missing",
    });
  });

  it("accepts a local development connection without TLS", () => {
    expect(parseDatabaseConfig({
      DATABASE_URL: "postgresql://postgres:postgres@127.0.0.1:54322/postgres",
    }).configured).toBe(true);
    expect(parseDatabaseConfig({
      DATABASE_URL: "postgresql://postgres:postgres@[::1]:54322/postgres",
    }).configured).toBe(true);
  });

  it("requires an explicit secure SSL mode for remote databases", () => {
    expect(parseDatabaseConfig({
      DATABASE_URL: "postgresql://user:secret@db.example.com:6543/postgres",
    })).toEqual({ configured: false, reason: "ssl-required" });
  });

  it("accepts a remote transaction-pooler URL with verified TLS", () => {
    const result = parseDatabaseConfig({
      DATABASE_URL: "postgresql://user:secret@pooler.example.com:6543/postgres?sslmode=verify-full",
    });
    expect(result.configured).toBe(true);
    if (result.configured) {
      expect(result.config.ssl).toEqual({ rejectUnauthorized: true });
      expect(result.config.connectionString).not.toContain("sslmode");
    }
  });

  it("pins a provided PEM root certificate while keeping full verification", () => {
    const pem = "-----BEGIN CERTIFICATE-----\nMIIBroot\n-----END CERTIFICATE-----";
    const remote = "postgresql://user:secret@pooler.example.com:6543/postgres?sslmode=verify-full";
    const result = parseDatabaseConfig({ DATABASE_URL: remote, DATABASE_SSL_ROOT_CERT: pem });
    expect(result.configured && result.config.ssl).toEqual({ rejectUnauthorized: true, ca: pem });

    // Hosting dashboards often store multi-line values with literal \n sequences.
    const escaped = parseDatabaseConfig({ DATABASE_URL: remote, DATABASE_SSL_ROOT_CERT: pem.replace(/\n/g, "\\n") });
    expect(escaped.configured && escaped.config.ssl).toEqual({ rejectUnauthorized: true, ca: pem });

    expect(parseDatabaseConfig({ DATABASE_URL: remote, DATABASE_SSL_ROOT_CERT: "not a certificate" }))
      .toEqual({ configured: false, reason: "invalid-root-cert" });
  });

  it("rejects non-PostgreSQL URLs", () => {
    expect(parseDatabaseConfig({ DATABASE_URL: "https://example.com/database" })).toEqual({
      configured: false,
      reason: "invalid",
    });
  });

  it("rejects duplicate SSL modes that the driver could interpret differently", () => {
    expect(parseDatabaseConfig({
      DATABASE_URL: "postgresql://user:secret@db.example.com/postgres?sslmode=verify-full&sslmode=disable",
    })).toEqual({ configured: false, reason: "ssl-required" });
  });

  it("rejects query parameters that can override the validated host or TLS behavior", () => {
    expect(parseDatabaseConfig({
      DATABASE_URL: "postgresql://user:secret@127.0.0.1/postgres?host=db.example.com",
    })).toEqual({ configured: false, reason: "invalid" });
    expect(parseDatabaseConfig({
      DATABASE_URL: "postgresql://user:secret@db.example.com/postgres?sslmode=verify-full&uselibpqcompat=true",
    })).toEqual({ configured: false, reason: "invalid" });
  });
});
