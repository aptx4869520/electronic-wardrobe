import { join } from "node:path";

// Plugins are named by path, not imported, and the path is absolute: Turbopack loads them from its own
// output folder, where "./tools" means nothing.
const config = { plugins: { [join(process.cwd(), "tools/postcss/pointer-state.cjs")]: {} } };
export default config;
