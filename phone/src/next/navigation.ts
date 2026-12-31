/** Stands in for `next/navigation`. */
import { useContext } from "react";
import { go, Here, refresh } from "../router";

const router = {
  push: (href: string) => void go(href),
  replace: (href: string) => void go(href, { replace: true }),
  refresh: () => void refresh(),
};
export const useRouter = () => router;
export const usePathname = () => useContext(Here).pathname;
export const useSearchParams = () => useContext(Here).searchParams;

export class NotFound extends Error {}
export function notFound(): never {
  throw new NotFound();
}
