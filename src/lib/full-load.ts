/** Leaves with a full page load on purpose, so nothing one account saw stays in memory for the next. */
export function fullLoad(path: string) {
  window.location.assign(path);
}
