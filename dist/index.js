import { renderDefaultPage } from "./page.js";
import { passwordsMatch, signToken, verifyToken } from "./token.js";
export { escapeHtml } from "./page.js";
export const FIELD_NAME = "site-lock-password";
const MAX_BODY_BYTES = 4096;
const THIRTY_DAYS = 60 * 60 * 24 * 30;
const DEFAULT_PUBLIC_PATHS = ["/robots.txt", "/favicon.ico", "/.well-known/*", "/_next/static/*"];
const BLOCKED_HEADERS = {
    "Cache-Control": "private, no-store",
    "X-Robots-Tag": "noindex, nofollow",
};
const PAGE_HEADERS = {
    ...BLOCKED_HEADERS,
    "Content-Type": "text/html; charset=utf-8",
    // The page has no scripts, so none are allowed.
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data: https:; font-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
    "Referrer-Policy": "same-origin",
    "X-Content-Type-Options": "nosniff",
};
/**
 * Off only when the value clearly says so. Any other value locks the site,
 * so a typo like SITE_LOCKED=ture never opens it by accident.
 */
export function isLockedValue(value) {
    return !["", "false", "0", "no", "off"].includes((value ?? "").trim().toLowerCase());
}
// A dot segment or an encoded slash could walk out of a public folder.
const PATH_TRICKS = /(^|\/)\.\.?(\/|$)|%2e|%2f|%5c|\\/i;
export function matchesPath(pathname, patterns) {
    if (PATH_TRICKS.test(pathname))
        return false;
    return patterns.some((pattern) => pattern.endsWith("/*")
        ? pathname.startsWith(pattern.slice(0, -1)) || pathname === pattern.slice(0, -2)
        : pathname === pattern);
}
function readCookie(request, name) {
    const prefix = `${name}=`;
    for (const part of (request.headers.get("cookie") ?? "").split(";")) {
        const cookie = part.trim();
        if (cookie.startsWith(prefix))
            return cookie.slice(prefix.length);
    }
    return null;
}
async function readPassword(request) {
    const type = request.headers.get("content-type") ?? "";
    if (!type.toLowerCase().startsWith("application/x-www-form-urlencoded") || !request.body) {
        return null;
    }
    // Read by hand so an oversized body is dropped instead of buffered.
    const reader = request.body.getReader();
    const decoder = new TextDecoder();
    let size = 0;
    let text = "";
    for (;;) {
        const { done, value } = await reader.read();
        if (done)
            break;
        size += value.byteLength;
        if (size > MAX_BODY_BYTES) {
            await reader.cancel();
            return null;
        }
        text += decoder.decode(value, { stream: true });
    }
    return new URLSearchParams(text + decoder.decode()).get(FIELD_NAME);
}
function isHttps(request, url) {
    const forwarded = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
    return (forwarded ?? url.protocol.replace(":", "")) === "https";
}
export function createSiteLock(options = {}) {
    const { locked = () => isLockedValue(process.env.SITE_LOCKED), password: getPassword = () => process.env.SITE_PASSWORD, apiPaths = ["/api/*"], renderPage = (props) => renderDefaultPage(props, options.page), rateLimit, cookieName = "site_unlock", maxAgeSeconds = THIRTY_DAYS, wrongPasswordDelayMs = 750, messages: { wrongPassword = "That password is not right. Please try again.", tooManyAttempts = "Too many attempts. Please wait a few minutes and try again.", } = {}, } = options;
    const publicPaths = [...DEFAULT_PUBLIC_PATHS, ...(options.publicPaths ?? [])];
    let warned = false;
    function page(error, status = 401) {
        return new Response(renderPage({ error, fieldName: FIELD_NAME }), {
            status,
            headers: PAGE_HEADERS,
        });
    }
    async function isAllowed(request) {
        if (!rateLimit)
            return true;
        try {
            return await rateLimit(request);
        }
        catch (error) {
            console.error("[site-lock] rateLimit failed:", error);
            return true;
        }
    }
    return async function siteLock(request) {
        if (!locked())
            return null;
        const url = new URL(request.url);
        if (matchesPath(url.pathname, publicPaths))
            return null;
        const password = getPassword() || null;
        if (!password && !warned) {
            warned = true;
            console.error("[site-lock] The site is locked but no password is set, so nobody can get in.");
        }
        const cookie = readCookie(request, cookieName);
        if (password && cookie && (await verifyToken(cookie, password)))
            return null;
        if (matchesPath(url.pathname, apiPaths)) {
            return Response.json({ error: "locked" }, { status: 401, headers: BLOCKED_HEADERS });
        }
        const method = request.method.toUpperCase();
        if (method === "GET" || method === "HEAD")
            return page(null);
        const submitted = method === "POST" ? await readPassword(request) : null;
        if (submitted === null)
            return new Response("Locked", { status: 401, headers: BLOCKED_HEADERS });
        if (!(await isAllowed(request)))
            return page(tooManyAttempts, 429);
        if (!password || !(await passwordsMatch(submitted, password))) {
            await new Promise((resolve) => setTimeout(resolve, wrongPasswordDelayMs));
            return page(wrongPassword);
        }
        // Back to the page they asked for. It is this request's own address, never
        // a value from the form, so it cannot send anyone to another site.
        url.pathname = url.pathname.replace(/^\/{2,}/, "/");
        const secure = isHttps(request, url) ? "; Secure" : "";
        const token = await signToken(password, maxAgeSeconds);
        return new Response(null, {
            status: 303,
            headers: {
                ...BLOCKED_HEADERS,
                Location: url.href,
                "Set-Cookie": `${cookieName}=${token}; Path=/; Max-Age=${maxAgeSeconds}; HttpOnly; SameSite=Lax${secure}`,
            },
        });
    };
}
