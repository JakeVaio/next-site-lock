# next-site-lock

A password page for a Next.js site that is not ready for visitors yet, like the one Shopify gives its own themes. It takes one file and two environment variables.

![The password page, after a wrong answer.](docs/site-lock.png)

- **Covers everything.** It runs before your pages, API routes and server actions, so there is nothing to wrap.
- **No password route.** Visitors enter the password at the address they asked for and carry on from there, so there is no redirect for anyone to abuse.
- **Fails shut.** A typo in `SITE_LOCKED` locks the site, and a missing password lets nobody in.
- **Signed cookie.** It never holds the password. Changing the password signs everyone out.
- **Hidden from search engines** while it is locked.
- **No dependencies, no database, no client JavaScript.**

## Install with your coding agent

Paste this into Claude Code, Cursor, Codex or similar:

```text
Add a pre-launch password page to this Next.js site using the
@jakevaio/next-site-lock package.

1. Install it with this project's package manager:
     npm install github:JakeVaio/next-site-lock#v0.1.0
   npm 12 and later block GitHub packages by default. If npm refuses, add the
   line allow-git=root to .npmrc in the project root and try again. Tell me if
   you did this.
2. Read node_modules/@jakevaio/next-site-lock/README.md before writing code.
3. Look for an existing proxy.ts or middleware.ts, in the root or in src/.
   - If there is one, keep all it does. Call the lock first, and return its
     response if there is one. Widen the matcher if it skips any pages.
   - If not, create it next to the app folder: proxy.ts exporting proxy for
     Next.js 16 and later, middleware.ts exporting middleware before that.
4. List anything that outside services call without a browser: payment or
   Shopify webhooks, health checks, cron routes. Add only those to publicPaths,
   and only if they check a signature or secret themselves. Show me the list.
5. Match the page to the site with the page option: heading, logo, accent
   colour. A logo from public/ must also be in publicPaths.
6. Add SITE_LOCKED and SITE_PASSWORD to the example env file with no real
   password in it. Never put the password in code, and never commit it.
7. Check it with SITE_LOCKED=true and a test password. Signed out: a page, an
   API route and a file in public/ must all return 401. A wrong password must
   be refused. The right one must return you to the page you asked for. With
   SITE_LOCKED=false the site must work as it did before.

Finish by telling me which environment variables to set on my host, and to
redeploy after changing them if my host needs that.
```

## Install by hand

```bash
npm install github:JakeVaio/next-site-lock#v0.1.0
```

npm 12 and later block packages from GitHub unless your project allows them. If you see that error, add `allow-git=root` to your project's `.npmrc`.

Then add one file, next to your `app` folder:

```ts
// proxy.ts
import { NextResponse, type NextRequest } from "next/server";
import { createSiteLock } from "@jakevaio/next-site-lock";

const siteLock = createSiteLock();

export async function proxy(request: NextRequest) {
  return (await siteLock(request)) ?? NextResponse.next();
}

export const config = { matcher: "/((?!_next/static/).*)" };
```

Tested with Next.js 15 and 16. Before 16, name the file `middleware.ts` and the function `middleware`.

Set the environment variables:

```bash
SITE_LOCKED=true
SITE_PASSWORD=choose-something-long
```

To launch, set `SITE_LOCKED=false`.

**Anything your `matcher` leaves out is not locked.** The one above leaves out only your built JavaScript and CSS. Those files can be fetched by someone who knows their names, so don't put secrets in them.

## Options

```ts
const siteLock = createSiteLock({
  publicPaths: ["/logo.svg", "/api/webhooks/*"],
  page: {
    heading: "Opening soon",
    message: "Got a password? Come on in.",
    logo: { src: "/logo.svg", alt: "Example shop" },
    accent: "#7c2d12",
  },
});
```

| Option | Default | |
| --- | --- | --- |
| `publicPaths` | `[]` | Exact paths, or folders ending in `/*`, that stay open. `/robots.txt`, `/favicon.ico`, `/.well-known/*` and `/_next/static/*` always do |
| `apiPaths` | `["/api/*"]` | Paths that get a JSON 401 instead of the page |
| `page` | | `title`, `heading`, `message`, `passwordLabel`, `buttonLabel`, `logo`, `accent`, `lang` |
| `renderPage` | | A function that returns your own HTML. Post a field named `fieldName` to the same address, and pass any text you did not write through `escapeHtml` |
| `rateLimit` | | Called before each attempt. Return `false` to refuse it |
| `maxAgeSeconds` | 30 days | How long a visitor stays in |
| `cookieName` | `"site_unlock"` | |
| `wrongPasswordDelayMs` | `750` | How long a wrong answer waits |
| `messages` | | `wrongPassword` and `tooManyAttempts` |
| `locked`, `password` | the environment variables | Functions, if your settings live elsewhere |

The page allows no scripts, and loads images only from your site, `data:` and `https:`.

### Slow down guessing

One shared password can be guessed, so use a long one. The delay slows one visitor, but not many requests at once. If your host has a rate limiter, connect it:

```ts
import { checkRateLimit } from "@vercel/firewall";

const siteLock = createSiteLock({
  rateLimit: async (request) => {
    const { rateLimited, error } = await checkRateLimit("site-password", { request });
    return !rateLimited && error !== "blocked";
  },
});
```

If the limiter itself breaks, the error is logged and the attempt goes ahead.

## What it is not

It keeps the public out of an unfinished site. It is not a login: everyone shares one password. Use real accounts to protect customer data.

## Licence

MIT
