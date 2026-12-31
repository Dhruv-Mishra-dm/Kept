import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { exportAll } from "@/server/account";
import { loadCtx } from "@/server/context";
import { listTasks } from "@/server/tasks";

/** Quotes a value, and stops spreadsheets from running a title such as "=1+1" as a formula. */
function cell(value: unknown): string {
  const text = String(value ?? "");
  return `"${(typeof value === "string" && /^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replaceAll('"', '""')}"`;
}

export async function GET(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  const ctx = session && (await loadCtx(session.user.id));
  if (!ctx) return new Response("Sign in first.", { status: 401 });

  const csv = new URL(request.url).searchParams.get("format") === "csv";
  const send = (body: string, type: string, ext: string) =>
    new Response(body, {
      headers: {
        "content-type": `${type}; charset=utf-8`,
        "content-disposition": `attachment; filename="kept-${ctx.today}.${ext}"`,
        "cache-control": "no-store",
      },
    });
  if (!csv) return send(JSON.stringify(await exportAll(ctx), null, 2), "application/json", "json");

  const rows = (await Promise.all((["open", "later", "done", "archived"] as const).map((view) => listTasks(ctx, { view }, 100_000)))).flat();
  const head = ["title", "status", "importance", "category", "goal", "estimate_min", "actual_min", "due", "completed", "postponed", "notes"];
  const lines = rows.map(({ task: t, category, goalTitle }) =>
    [t.title, t.status, t.importance, category?.name, goalTitle, t.estimateMin, t.actualMin, t.dueDate, t.completedDay, t.postponeCount, t.notes].map(cell).join(","),
  );
  return send(`\uFEFF${[head.join(","), ...lines].join("\r\n")}\r\n`, "text/csv", "csv");
}
