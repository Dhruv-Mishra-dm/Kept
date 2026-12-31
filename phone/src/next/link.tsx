import type { AnchorHTMLAttributes } from "react";
import { go } from "../router";

/** Stands in for `next/link`: the same anchor, without a server behind it. */
export default function Link({ href, onClick, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  return (
    <a
      {...rest}
      href={href}
      onClick={(e) => {
        onClick?.(e);
        if (e.defaultPrevented) return;
        e.preventDefault();
        void go(href);
      }}
    />
  );
}
