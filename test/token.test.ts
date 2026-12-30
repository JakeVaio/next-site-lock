import { describe, expect, it } from "vitest";
import { passwordsMatch, signToken, verifyToken } from "../src/token.js";

const NOW = 1_700_000_000_000;

describe("unlock token", () => {
  it("is valid until it expires", async () => {
    const token = await signToken("secret", 60, NOW);
    expect(await verifyToken(token, "secret", NOW)).toBe(true);
    expect(await verifyToken(token, "secret", NOW + 59_000)).toBe(true);
    expect(await verifyToken(token, "secret", NOW + 60_000)).toBe(false);
  });

  it("stops working when the password changes", async () => {
    const token = await signToken("secret", 60, NOW);
    expect(await verifyToken(token, "new secret", NOW)).toBe(false);
    expect(await verifyToken(token, "", NOW)).toBe(false);
  });

  it("rejects a changed expiry or signature", async () => {
    const [version, expires, signature] = (await signToken("secret", 60, NOW)).split(".");
    const other = signature!.startsWith("A") ? "B" : "A";
    expect(await verifyToken(`${version}.${Number(expires) + 1}.${signature}`, "secret", NOW)).toBe(false);
    expect(await verifyToken(`${version}.${expires}.${other}${signature!.slice(1)}`, "secret", NOW)).toBe(false);
  });

  it.each(["", "v1..", "v2.9999999999.x", "v1.9999999999.!!!", "v1.1.2.3", "v1.9999999999.abc"])(
    "rejects %j",
    async (token) => expect(await verifyToken(token, "secret", NOW)).toBe(false),
  );
});

it("matches only the exact password", async () => {
  expect(await passwordsMatch("open sesame", "open sesame")).toBe(true);
  expect(await passwordsMatch("open sesam", "open sesame")).toBe(false);
  expect(await passwordsMatch("", "")).toBe(false);
});
