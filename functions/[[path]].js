// Root-level Olyra URL redirects. Pages invokes this catch-all after static assets/routes.
export async function onRequest(context) {
  const response = await context.next();
  if (response.status !== 404) return response;

  const url = new URL(context.request.url);
  const parts = url.pathname.split("/").filter(Boolean);
  if (parts.length !== 1) return response;

  const slug = parts[0].toLowerCase();
  if (!/^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])?$/.test(slug)) return response;

  const links = context.env?.URL_LINKS;
  if (!links) return response;

  const destination = await links.get(`slug:${slug}`);
  if (!destination) return response;

  try {
    const target = new URL(destination);
    if (!["http:", "https:"].includes(target.protocol)) return response;
    return Response.redirect(target.toString(), 302);
  } catch {
    return response;
  }
}
