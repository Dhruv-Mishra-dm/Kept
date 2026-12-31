import { expect, it } from "vitest";
import { isLocalHost } from "./local";

it("only answers to this computer's own names", () => {
  for (const ok of ["localhost", "localhost:3210", "127.0.0.1:3000", "[::1]:3000"]) expect(isLocalHost(ok)).toBe(true);
  for (const no of [null, "", "192.168.1.20:3210", "example.com:3210", "localhost.example.com", "127.0.0.1.example.com:3210", "x@localhost"]) {
    expect(isLocalHost(no)).toBe(false);
  }
});
