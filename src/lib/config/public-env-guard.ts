// NEXT_PUBLIC_ values are copied into the JavaScript every visitor downloads. On 2026-10-15 a
// whole .env file was pasted into one of them and the deployed bundle exposed server secrets.
// The build now refuses public values that look like more than a single setting.

export interface PublicEnvProblem {
  readonly name: string;
  readonly reason: string;
}

const MAX_PUBLIC_VALUE_LENGTH = 300;
const SECRET_MARKERS = ["PRIVATE KEY", "BEGIN ", "sb_secret_", "r8_", "service_role"];

export function findPublicEnvProblems(
  environment: Readonly<Record<string, string | undefined>>,
): PublicEnvProblem[] {
  const problems: PublicEnvProblem[] = [];
  for (const [name, value] of Object.entries(environment)) {
    if (!name.startsWith("NEXT_PUBLIC_") || !value) continue;
    // Vercel injects its own system variables under this prefix (for example the multi-line
    // NEXT_PUBLIC_VERCEL_GIT_COMMIT_MESSAGE). They hold deployment metadata, not our settings.
    if (name.startsWith("NEXT_PUBLIC_VERCEL_")) continue;
    if (/[\r\n]|\\n/.test(value)) problems.push({ name, reason: "contains a line break" });
    else if (/(^|\s)[A-Z][A-Z0-9_]{2,}=/.test(value)) problems.push({ name, reason: "contains another variable assignment" });
    else if (SECRET_MARKERS.some((marker) => value.includes(marker))) problems.push({ name, reason: "looks like a secret" });
    else if (value.length > MAX_PUBLIC_VALUE_LENGTH) problems.push({ name, reason: "is unusually long" });
  }
  return problems;
}

// Throws with variable names and reasons only, never the values.
export function assertPublicEnvIsSafe(environment: Readonly<Record<string, string | undefined>>): void {
  const problems = findPublicEnvProblems(environment);
  if (problems.length === 0) return;
  const list = problems.map((problem) => `${problem.name} ${problem.reason}`).join("; ");
  throw new Error(`Refusing to build: public environment variables would leak into the browser bundle (${list}).`);
}
