/** Stands in for `next/headers`. Only the theme is kept in a cookie. */
export const cookies = async () => ({
  get(name: string) {
    const found = document.cookie.split("; ").find((c) => c.startsWith(`${name}=`));
    return found ? { name, value: found.slice(name.length + 1) } : undefined;
  },
});
