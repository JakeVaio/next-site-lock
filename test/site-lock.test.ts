import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createSiteLock,
  FIELD_NAME,
  isLockedValue,
  matchesPath,
  type SiteLockOptions,
} from "../src/index.js";

const PASSWORD = "open sesame";
const setup = (options: SiteLockOptions = {}) =>
  createSiteLock({
    locked: () => true,
    password: () => PASSWORD,
    wrongPasswordDelayMs: 0,
    ...options,
  });
const get = (path: string, headers: Record<string, string> = {}) =>
  new Request(`https://shop.test${path}`, { headers });
const submit = (path: string, password: string, headers: Record<string, string> = {}) =>
  new Request(`https://shop.test${path}`, {
    method: "POST",
    headers,
    body: new URLSearchParams({ [FIELD_NAME]: password }),
  });

let consoleError: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("the switch", () => {
  it.each([undefined, "", "false", "FALSE", "0", "no", "off", " false "])("%j is open", (value) =>
    expect(isLockedValue(value)).toBe(false),
  );
  it.each(["true", "TRUE", "1", "yes", "ture"])("%j is locked", (value) =>
    expect(isLockedValue(value)).toBe(true),
  );

  it("reads the environment on each request", async () => {
    const lock = createSiteLock();
    vi.stubEnv("SITE_LOCKED", "false");
    expect(await lock(get("/"))).toBeNull();
    vi.stubEnv("SITE_LOCKED", "true");
    vi.stubEnv("SITE_PASSWORD", PASSWORD);
    expect((await lock(get("/")))?.status).toBe(401);
  });
});

describe("while locked", () => {
  it("shows the password page at any address, never cached or indexed", async () => {
    const response = (await setup()(get("/products/chair?size=2")))!;
    expect(response.status).toBe(401);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(await response.text()).toContain("This site is not open yet");
  });

  it("answers API calls with JSON", async () => {
    const response = (await setup()(get("/api/search")))!;
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "locked" });
  });

  it.each(["/robots.txt", "/.well-known/acme-challenge/x", "/_next/static/a.js", "/logo.svg", "/hooks/orders"])(
    "leaves %s open",
    async (path) => {
      const lock = setup({ publicPaths: ["/logo.svg", "/hooks/*"] });
      expect(await lock(get(path))).toBeNull();
    },
  );

  it.each(["/logo.svg/x", "/hooksecret", "/products/a.js", "/_next/image?url=x", "/_next/data/x.json"])(
    "locks %s",
    async (path) => {
      const lock = setup({ publicPaths: ["/logo.svg", "/hooks/*"] });
      expect((await lock(get(path)))?.status).toBe(401);
    },
  );

  it.each(["/hooks/../account", "/hooks/%2e%2e/account", "/hooks/..%2faccount", "/hooks/..\\account"])(
    "does not let %s walk out of a public folder",
    (path) => expect(matchesPath(path, ["/hooks/*"])).toBe(false),
  );

  it("refuses other methods and posts that are not the password form", async () => {
    const lock = setup();
    const requests = [
      new Request("https://shop.test/", { method: "DELETE" }),
      new Request("https://shop.test/", { method: "POST", body: "{}" }),
      new Request("https://shop.test/", { method: "POST", body: new URLSearchParams({ email: "a" }) }),
      submit("/", "x".repeat(5000)),
    ];
    for (const request of requests) {
      const response = (await lock(request))!;
      expect(response.status).toBe(401);
      expect(response.headers.has("set-cookie")).toBe(false);
    }
  });
});

describe("the password", () => {
  it("unlocks and returns to the page they asked for", async () => {
    const lock = setup();
    const response = (await lock(submit("/products/chair?size=2", PASSWORD)))!;
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("https://shop.test/products/chair?size=2");
    const cookie = response.headers.get("set-cookie")!;
    expect(cookie).toMatch(/; HttpOnly; SameSite=Lax; Secure$/);
    expect(cookie).not.toContain(PASSWORD);

    const headers = { cookie: `other=1; ${cookie.split(";")[0]}` };
    expect(await lock(get("/account", headers))).toBeNull();
    expect(await lock(get("/api/search", headers))).toBeNull();
    expect((await setup({ password: () => "changed" })(get("/", headers)))?.status).toBe(401);
  });

  it("stays on this site when the path looks like another one", async () => {
    const response = (await setup()(submit("//evil.example/x", PASSWORD)))!;
    expect(response.headers.get("location")).toBe("https://shop.test/evil.example/x");
  });

  it("drops Secure on plain http, so local testing works", async () => {
    const request = new Request("http://localhost:3000/", {
      method: "POST",
      body: new URLSearchParams({ [FIELD_NAME]: PASSWORD }),
    });
    expect((await setup()(request))!.headers.get("set-cookie")).not.toContain("Secure");
  });

  it("refuses a wrong password and says so", async () => {
    const response = (await setup()(submit("/", "guess")))!;
    expect(response.status).toBe(401);
    expect(response.headers.has("set-cookie")).toBe(false);
    const html = await response.text();
    expect(html).toContain('role="alert"');
    expect(html).not.toContain("guess");
  });

  it("lets nobody in when no password is set, and warns once", async () => {
    const lock = setup({ password: () => undefined });
    expect((await lock(submit("/", "")))?.status).toBe(401);
    expect((await lock(submit("/", "undefined")))?.status).toBe(401);
    expect(consoleError).toHaveBeenCalledTimes(1);
  });

  it("asks the rate limiter first, and carries on if it breaks", async () => {
    const refused = (await setup({ rateLimit: () => false })(submit("/", PASSWORD)))!;
    expect(refused.status).toBe(429);
    expect(refused.headers.has("set-cookie")).toBe(false);
    const broken = setup({ rateLimit: () => Promise.reject(new Error("down")) });
    expect((await broken(submit("/", PASSWORD)))?.status).toBe(303);
  });
});

describe("the page", () => {
  it("escapes everything you give it", async () => {
    const nasty = `"><script>alert(1)</script>`;
    const lock = setup({
      page: {
        title: nasty,
        heading: nasty,
        message: nasty,
        buttonLabel: nasty,
        logo: { src: nasty, alt: nasty },
        accent: "red}</style><script>",
      },
    });
    expect(await (await lock(get("/")))!.text()).not.toContain("<script>");
  });

  it("can be replaced", async () => {
    const lock = setup({ renderPage: ({ fieldName }) => `<!doctype html><input name="${fieldName}">` });
    expect(await (await lock(get("/")))!.text()).toBe(`<!doctype html><input name="${FIELD_NAME}">`);
  });
});
