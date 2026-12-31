/** One value from the address bar, trimmed and kept short. Anything else is ignored. */
export function param(params: Record<string, string | string[] | undefined>, name: string): string | undefined {
  const value = params[name];
  return typeof value === "string" && value.trim() ? value.trim().slice(0, 100) : undefined;
}
