import { isLocalHost } from "@/lib/local";
import { news } from "@/server/phone";

/** Asked every few seconds by an open window: has a phone changed anything? */
export function GET(request: Request) {
  if (!isLocalHost(request.headers.get("host"))) return new Response(null, { status: 403 });
  return Response.json(news(), { headers: { "cache-control": "no-store" } });
}
