// Cookie value: v1.<expires, in seconds>.<HMAC-SHA256 signature>
// The key is derived from the password, so changing the password signs
// everyone out, and there is no second secret to look after.
const encoder = new TextEncoder();
const keys = new Map();
async function sha256(value) {
    return new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value)));
}
async function signingKey(password) {
    const digest = await sha256(`next-site-lock:key:v1:${password}`);
    // Cached by the derived key, so the password itself is never kept.
    const id = digest.join(",");
    let key = keys.get(id);
    if (!key) {
        key = crypto.subtle.importKey("raw", digest, { name: "HMAC", hash: "SHA-256" }, false, [
            "sign",
            "verify",
        ]);
        keys.set(id, key);
    }
    return key;
}
const message = (expires) => encoder.encode(`next-site-lock:unlock:v1:${expires}`);
function toBase64Url(bytes) {
    return btoa(String.fromCharCode(...bytes))
        .replaceAll("+", "-")
        .replaceAll("/", "_")
        .replaceAll("=", "");
}
function fromBase64Url(value) {
    // An HMAC-SHA256 signature is always 43 characters.
    if (!/^[A-Za-z0-9_-]{43}$/.test(value))
        return null;
    const binary = atob(value.replaceAll("-", "+").replaceAll("_", "/"));
    return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}
export async function signToken(password, maxAgeSeconds, now = Date.now()) {
    const expires = Math.floor(now / 1000) + maxAgeSeconds;
    const signature = await crypto.subtle.sign("HMAC", await signingKey(password), message(expires));
    return `v1.${expires}.${toBase64Url(new Uint8Array(signature))}`;
}
export async function verifyToken(token, password, now = Date.now()) {
    if (!password)
        return false;
    const match = /^v1\.(\d{1,15})\.([^.]+)$/.exec(token);
    if (!match)
        return false;
    const expires = Number(match[1]);
    if (expires <= Math.floor(now / 1000))
        return false;
    const signature = fromBase64Url(match[2]);
    if (!signature)
        return false;
    return crypto.subtle.verify("HMAC", await signingKey(password), signature, message(expires));
}
/** Compares digests in full, so the time taken says nothing about the password. */
export async function passwordsMatch(submitted, expected) {
    if (!submitted || !expected)
        return false;
    const [left, right] = await Promise.all([sha256(submitted), sha256(expected)]);
    let difference = 0;
    for (let index = 0; index < left.length; index += 1)
        difference |= left[index] ^ right[index];
    return difference === 0;
}
