/** Where to go after signing in when nothing (or nothing safe) was asked for. */
export const HOME_PATH = "/inventario";

/**
 * The page to return to after signing in: only a path on this site. Anything else
 * (another origin, a protocol-relative "//host", a backslash trick) falls back to HOME_PATH.
 */
export function safeReturnPath(raw: string | null | undefined): string {
  if (!raw) return HOME_PATH;
  const value = raw.trim();
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return HOME_PATH;
  if (/[\u0000-\u001f]/.test(value)) return HOME_PATH;
  if (value === "/ingresar" || value.startsWith("/ingresar?")) return HOME_PATH;
  return value;
}
