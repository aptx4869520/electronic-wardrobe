export interface DatabaseConfig {
  readonly connectionString: string;
  // `ca` pins the provider's root certificate when it is not in Node's default trust store
  // (Supabase's poolers are signed by Supabase's own root CA).
  readonly ssl: false | { readonly rejectUnauthorized: true; readonly ca?: string };
}

export type DatabaseConfigResult =
  | { readonly configured: true; readonly config: DatabaseConfig }
  | { readonly configured: false; readonly reason: "missing" | "invalid" | "ssl-required" | "invalid-root-cert" };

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

  // Optional PEM root certificate, e.g. Supabase's "prod-ca-2021.crt". It is public, not a secret.
  const rootCert = environment.DATABASE_SSL_ROOT_CERT?.replace(/\\n/g, "\n").trim();
  if (rootCert && !/^-----BEGIN CERTIFICATE-----[\s\S]+-----END CERTIFICATE-----$/.test(rootCert)) {
    return { configured: false, reason: "invalid-root-cert" };
  }

  url.searchParams.delete("sslmode");
  return {
    configured: true,
    config: {
      connectionString: url.toString(),
      ssl: isLocal ? false : { rejectUnauthorized: true, ...(rootCert ? { ca: rootCert } : {}) },
    },
  };
}
