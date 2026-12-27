const ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";
const RESERVED = new Set([
  "api", "tools", "games", "assets", "docs", "founders", "functions",
  "favicon.ico", "robots.txt", "sitemap.xml", "index.html", "styles.css",
  "brands.css", "olyralogo.svg", "license", "readme.md"
]);
const headers = {
  "content-type": "application/json; charset=utf-8",
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, OPTIONS",
  "access-control-allow-headers": "content-type",
  "cache-control": "no-store"
};
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers });

function randomSlug(length = 8) {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, byte => ALPHABET[byte % ALPHABET.length]).join("");
}

function validSlug(value) {
  return typeof value === "string" &&
    /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(value) &&
    !RESERVED.has(value);
}

export async function onRequest(context) {
  if (context.request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (context.request.method !== "POST") return json({ error: "Method not allowed." }, 405);

  const links = context.env?.URL_LINKS;
  if (!links) return json({ error: "Custom Olyra links are not configured yet. Ask the site administrator to bind the URL_LINKS KV namespace." }, 503);

  try {
    const body = await context.request.json();
    const rawUrl = typeof body?.url === "string" ? body.url.trim() : "";
    if (!rawUrl) return json({ error: "Enter a URL to shorten." }, 400);

    let target;
    try { target = new URL(rawUrl); }
    catch { return json({ error: "Enter a valid URL beginning with http:// or https://." }, 400); }

    if (!["http:", "https:"].includes(target.protocol)) return json({ error: "Only HTTP and HTTPS URLs are supported." }, 400);
    if (target.toString().length > 8192) return json({ error: "That URL is too long to shorten." }, 413);

    const requestedSlug = typeof body.slug === "string" ? body.slug.trim().toLowerCase() : "";
    if (requestedSlug && !validSlug(requestedSlug)) {
      return json({ error: "Use 3–40 lowercase letters, numbers or hyphens. Slugs must start and end with a letter or number; reserved paths cannot be used." }, 400);
    }

    let slug = requestedSlug;
    if (slug) {
      if (await links.get(`slug:${slug}`)) return json({ error: "That custom slug is already taken. Try another one." }, 409);
    } else {
      for (let attempt = 0; attempt < 8; attempt++) {
        const candidate = randomSlug();
        if (!(await links.get(`slug:${candidate}`))) { slug = candidate; break; }
      }
      if (!slug) return json({ error: "Could not create a unique short link. Please try again." }, 503);
    }

    await links.put(`slug:${slug}`, target.toString());
    const shortUrl = new URL(`/${slug}`, context.request.url).toString();
    return json({ ok: true, slug, shortUrl, destination: target.toString() });
  } catch {
    return json({ error: "Unable to create that short link right now." }, 400);
  }
}