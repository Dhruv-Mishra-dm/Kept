import { App } from "@capacitor/app";
import { createRoot } from "react-dom/client";
import { installSync } from "@/server/sync";
import { migrate } from "./migrate";
import { cookies } from "./next/headers";
import "./phone.css";
import { Router } from "./router";

const theme = (await cookies()).get("theme")?.value;
if (theme === "light" || theme === "dark") document.documentElement.dataset.theme = theme;
await migrate();
await installSync();
// Android's Back closes what is open, then goes to the page before, then leaves the app.
void App.addListener("backButton", ({ canGoBack }) => {
  const box = document.querySelector<HTMLDialogElement>("dialog[open]");
  const menu = document.querySelector("[role=menu]");
  if (box) box.close();
  else if (menu) (menu.contains(document.activeElement) ? document.activeElement! : menu).dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  else if (canGoBack) history.back();
  else void App.minimizeApp();
});
createRoot(document.getElementById("root")!).render(<Router />);
