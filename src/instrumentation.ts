/** Runs once when the server starts. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { openDoor } = await import("./server/phone");
  // The app has to start, even if something else is using the phone's port.
  await openDoor().catch((error) => console.error("The phone cannot connect:", error));
}
