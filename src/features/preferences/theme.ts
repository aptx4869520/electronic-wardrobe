// Light and dark (owner, 2026-11-24): the site follows the system until the member chooses; the choice
// is kept in this browser (localStorage) and set on <html data-theme> before the first paint by
// THEME_SCRIPT, so a dark page never flashes light. Nothing is stored on the server.

export const THEME_STORAGE_KEY = "ordrobe-theme";
export type Theme = "light" | "dark";

// Runs in <head> before the page paints. Kept tiny and free of imports.
export const THEME_SCRIPT = `try{var t=localStorage.getItem("${THEME_STORAGE_KEY}");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;

export const isTheme = (value: unknown): value is Theme => value === "light" || value === "dark";
