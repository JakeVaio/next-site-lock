import { type PageOptions, type PageProps } from "./page.js";
export { escapeHtml, type PageOptions, type PageProps } from "./page.js";
export interface SiteLockOptions {
    /** Whether the site is locked. Default: the SITE_LOCKED environment variable. */
    locked?: () => boolean;
    /** The password. Default: the SITE_PASSWORD environment variable. */
    password?: () => string | undefined;
    /**
     * Paths that stay open while locked. Exact ("/logo.svg") or a whole folder
     * ("/webhooks/*"). These are added to the defaults: /robots.txt,
     * /favicon.ico, /.well-known/* and /_next/static/*.
     */
    publicPaths?: readonly string[];
    /** Paths that get a JSON 401 instead of the password page. Default "/api/*". */
    apiPaths?: readonly string[];
    /** Words and colours for the built-in page. */
    page?: PageOptions;
    /** Replaces the built-in page. Must return a full HTML document. */
    renderPage?: (props: PageProps) => string;
    /**
     * Called before each password attempt. Return false to refuse it. If it
     * throws, the error is logged and the attempt goes ahead.
     */
    rateLimit?: (request: Request) => boolean | Promise<boolean>;
    cookieName?: string;
    /** How long a visitor stays in. Default 30 days. */
    maxAgeSeconds?: number;
    /** How long a wrong answer waits, to slow down guessing. Default 750. */
    wrongPasswordDelayMs?: number;
    messages?: {
        wrongPassword?: string;
        tooManyAttempts?: string;
    };
}
/** Returns the response to send while locked, or null to let the request through. */
export type SiteLock = (request: Request) => Promise<Response | null>;
export declare const FIELD_NAME = "site-lock-password";
/**
 * Off only when the value clearly says so. Any other value locks the site,
 * so a typo like SITE_LOCKED=ture never opens it by accident.
 */
export declare function isLockedValue(value: string | undefined): boolean;
export declare function matchesPath(pathname: string, patterns: readonly string[]): boolean;
export declare function createSiteLock(options?: SiteLockOptions): SiteLock;
