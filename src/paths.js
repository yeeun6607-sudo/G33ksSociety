// Vite replaces BASE_URL for production; Node-only tests use the root fallback.
export const appBase = import.meta.env?.BASE_URL ?? '/';
export function publicAsset(path) {
  return `${appBase}${path.replace(/^\/+/, '')}`;
}
