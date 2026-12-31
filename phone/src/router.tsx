import { createContext, Fragment, type ReactNode, startTransition, useLayoutEffect, useState } from "react";
import AppLayout from "@/app/(app)/layout";
import ErrorPage from "@/app/(app)/error";
import NotFoundPage from "@/app/(app)/not-found";
import { NotFound } from "./next/navigation";
import { planReminders } from "./reminders";
import { getCtx } from "./session";
import { syncSoon } from "./sync";

type Params = Record<string, string>;
interface Page {
  default: (props: { params: Promise<Params>; searchParams: Promise<Record<string, string | string[]>> }) => ReactNode | Promise<ReactNode>;
  metadata?: { title?: string };
}

// The pages are plain async functions that read the database and return elements, so they run here unchanged.
const files = import.meta.glob<Page>("../../src/app/*/**/page.tsx", { eager: true });
const routes = Object.entries(files)
  .map(([file, page]) => ({ page, parts: file.replace("../../src/app", "").replace("/(app)", "").split("/").slice(1, -1) }))
  // A fixed name wins over a placeholder: /habits/new before /habits/[id].
  .sort((a, b) => a.parts.join("/").split("[").length - b.parts.join("/").split("[").length);

function match(pathname: string) {
  const parts = pathname.split("/").filter(Boolean).map(decodeURIComponent);
  for (const route of routes) {
    if (route.parts.length !== parts.length) continue;
    const params: Params = {};
    if (route.parts.every((p, i) => (p.startsWith("[") ? ((params[p.slice(1, -1)] = parts[i]), true) : p === parts[i]))) return { page: route.page, params };
  }
  return null;
}

interface View { pathname: string; searchParams: URLSearchParams; element: ReactNode; scroll: number | null }
export const Here = createContext<Pick<View, "pathname" | "searchParams">>({ pathname: "/today", searchParams: new URLSearchParams() });

async function draw(url: URL): Promise<ReactNode> {
  const found = match(url.pathname);
  const search: Record<string, string | string[]> = {};
  for (const key of new Set(url.searchParams.keys())) {
    const all = url.searchParams.getAll(key);
    search[key] = all.length > 1 ? all : all[0];
  }
  let page: ReactNode;
  let title: string | undefined;
  try {
    if (!found) throw new NotFound();
    page = await found.page.default({ params: Promise.resolve(found.params), searchParams: Promise.resolve(search) });
    title = found.page.metadata?.title;
  } catch (error) {
    if (!(error instanceof NotFound)) {
      console.error(error);
      return <ErrorPage reset={() => void refresh()} />;
    }
    page = <NotFoundPage />;
  }
  document.title = title ? `${title} · Kept` : "Kept";
  // Keyed by address, so nothing typed on one page turns up on the next.
  return AppLayout({ children: <Fragment key={url.pathname}>{page}</Fragment> });
}

let setView: ((view: View) => void) | null = null;
let turn = 0;
async function show(scroll: number | null) {
  const mine = ++turn;
  const url = new URL(location.href);
  if (url.pathname === "/") {
    url.pathname = "/today";
    history.replaceState(null, "", url);
  }
  const element = await draw(url);
  if (mine !== turn) return; // something newer is already being drawn
  startTransition(() => setView?.({ pathname: url.pathname, searchParams: url.searchParams, element, scroll }));
  // Whatever changed, the alarms and the computer follow.
  void getCtx().then(planReminders).then(syncSoon).catch(console.error);
}

/** Reads the current page again. */
export const refresh = () => show(null);

export function go(href: string, { replace = false } = {}) {
  history.replaceState({ scroll: scrollY }, "");
  if (replace) history.replaceState(null, "", href);
  else history.pushState(null, "", href);
  return show(replace ? null : 0);
}

export function Router() {
  const [view, set] = useState<View | null>(null);
  useLayoutEffect(() => {
    setView = set;
    history.scrollRestoration = "manual";
    const back = (e: PopStateEvent) => void show(e.state?.scroll ?? 0);
    addEventListener("popstate", back);
    void show(null);
    return () => removeEventListener("popstate", back);
  }, []);
  useLayoutEffect(() => {
    const target = view && view.scroll !== null && location.hash && document.getElementById(location.hash.slice(1));
    if (target) target.scrollIntoView();
    else if (view && view.scroll !== null) scrollTo(0, view.scroll);
  }, [view]);
  return view && <Here value={view}>{view.element}</Here>;
}
