export interface DatabaseConfig {
  readonly connectionString: string;
  readonly ssl: false | { readonly rejectUnauthorized: true };
}

export type DatabaseConfigResult =
  | { readonly configured: true; readonly config: DatabaseConfig }
  | { readonly configured: false; readonly reason: "missing" | "invalid" | "ssl-required" };

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);
const DRIVER_OVERRIDE_PARAMETERS = [
  "host",
  "sslcert",
  "sslkey",
  "sslrootcert",
  "uselibpqcompat",
] as const;

export function parseDatabaseConfig(
  environment: Readonly<Record<string, string | undefined>> = process.env,
): DatabaseConfigResult {
  const connectionString = environment.DATABASE_URL?.trim();
  if (!connectionString) return { configured: false, reason: "missing" };

  let url: URL;
  try {
    url = new URL(connectionString);
  } catch {
    return { configured: false, reason: "invalid" };
  }

  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname || !url.username) {
    return { configured: false, reason: "invalid" };
  }

  if (DRIVER_OVERRIDE_PARAMETERS.some((parameter) => url.searchParams.has(parameter))) {
    return { configured: false, reason: "invalid" };
  }

  const sslModes = url.searchParams.getAll("sslmode");
  const isLocal = LOCAL_HOSTS.has(url.hostname);
  if (!isLocal && (sslModes.length !== 1 || sslModes[0]?.toLowerCase() !== "verify-full")) {
    return { configured: false, reason: "ssl-required" };
  }
  if (isLocal && sslModes.length > 0) {
    return { configured: false, reason: "invalid" };
  }

  url.searchParams.delete("sslmode");
  return {
    configured: true,
    config: {
      connectionString: url.toString(),
      ssl: isLocal ? false : { rejectUnauthorized: true },
    },
  };
}
