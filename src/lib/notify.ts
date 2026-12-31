/** Shows a system notification if the person allowed them. Only works while the app is open. */
export function notify(title: string, body?: string) {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  try {
    new Notification(title, { body, icon: "/icon-192.png" });
  } catch {
    // Chrome on Android only allows this from a service worker, which the app does not have.
  }
}
