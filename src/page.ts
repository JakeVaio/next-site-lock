export interface PageOptions {
  /** Browser tab title. */
  title?: string;
  heading?: string;
  message?: string;
  buttonLabel?: string;
  passwordLabel?: string;
  /** Image above the heading. A path on your site must also be in publicPaths. */
  logo?: { src: string; alt: string; width?: number };
  /** Button and focus colour. Any CSS colour. */
  accent?: string;
  /** The page's language. Default "en". */
  lang?: string;
}

export interface PageProps {
  /** What went wrong with the last attempt, or null. */
  error: string | null;
  /** The name the password input must have. */
  fieldName: string;
}

const ENTITIES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ENTITIES[character]!);
}

export function renderDefaultPage(
  { error, fieldName }: PageProps,
  {
    title = "Password",
    heading = "This site is not open yet",
    message = "Enter the password to continue.",
    buttonLabel = "Enter",
    passwordLabel = "Password",
    logo,
    accent = "#1d4ed8",
    lang = "en",
  }: PageOptions = {},
): string {
  // The colour goes inside a <style> tag, so allow only what a colour needs.
  const color = /^[\w#(),.%\s/-]+$/.test(accent) ? accent : "#1d4ed8";
  const image = logo
    ? `<img src="${escapeHtml(logo.src)}" alt="${escapeHtml(logo.alt)}" width="${Number(logo.width ?? 160)}">`
    : "";
  return `<!doctype html>
<html lang="${escapeHtml(lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${escapeHtml(title)}</title>
<style>
:root { color-scheme: light dark; --accent: ${color}; --bg: #fff; --text: #18181b; --muted: #5b5b64; --line: #8a8a94; --error: #b91c1c; }
@media (prefers-color-scheme: dark) { :root { --bg: #131316; --text: #f4f4f5; --muted: #a9a9b3; --line: #74747f; --error: #fca5a5; } }
* { box-sizing: border-box; }
body { margin: 0; min-height: 100vh; min-height: 100svh; display: grid; place-items: center; padding: 1.5rem; background: var(--bg); color: var(--text); font: 1rem/1.5 system-ui, sans-serif; }
main { width: 100%; max-width: 22rem; }
img { display: block; max-width: 100%; height: auto; margin: 0 0 2rem; }
h1 { margin: 0 0 .25rem; font-size: 1.5rem; line-height: 1.25; text-wrap: balance; }
p { margin: 0 0 1.5rem; color: var(--muted); }
label { display: block; margin-bottom: .375rem; font-weight: 600; }
input, button { width: 100%; min-height: 2.75rem; border-radius: .375rem; font: inherit; }
input { padding: 0 .75rem; border: 1px solid var(--line); background: transparent; color: inherit; }
input[aria-invalid] { border-color: var(--error); }
button { margin-top: 1rem; border: 0; background: var(--accent); color: #fff; font-weight: 600; cursor: pointer; }
:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
#error { margin: .5rem 0 0; color: var(--error); }
</style>
</head>
<body>
<main>
${image}
<h1>${escapeHtml(heading)}</h1>
<p>${escapeHtml(message)}</p>
<form method="post">
<label for="password">${escapeHtml(passwordLabel)}</label>
<input id="password" name="${escapeHtml(fieldName)}" type="password" autocomplete="current-password" required autofocus${error ? ' aria-invalid="true" aria-describedby="error"' : ""}>
${error ? `<p id="error" role="alert">${escapeHtml(error)}</p>` : ""}
<button type="submit">${escapeHtml(buttonLabel)}</button>
</form>
</main>
</body>
</html>`;
}
