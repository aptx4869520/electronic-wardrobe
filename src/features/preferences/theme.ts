// Light and dark: the site is light until the member chooses (owner, 2026-12-11; it followed the system
// before). The choice (light, dark, or "system" to follow the device) is kept in this browser
// (localStorage) and set on <html data-theme> before the first paint by THEME_SCRIPT, so a dark page
// never flashes light. Nothing is stored on the server.

export const THEME_STORAGE_KEY = "ordrobe-theme";
export type Theme = "light" | "dark";

// Runs in <head> before the page paints. Kept tiny and free of imports.
export const THEME_SCRIPT = `try{var t=localStorage.getItem("${THEME_STORAGE_KEY}");if(t==="light"||t==="dark"||t==="system")document.documentElement.dataset.theme=t}catch(e){}`;

export const isTheme = (value: unknown): value is Theme => value === "light" || value === "dark";
