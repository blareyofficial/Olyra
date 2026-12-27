# Deployment and configuration

## Hosting model

Olyra is structured for Cloudflare Pages: static files are served directly and files under `functions/` become Pages Functions. A connected GitHub repository can be configured to build/deploy on pushes to the selected production branch.

The repository currently does not declare a root `package.json`, framework build command, or compiled output directory in the files inspected. For a static-first Pages deployment, configure the repository root as the project root and use no build command unless the project is later given an actual build step. The output directory should match the root static assets for this repository. Confirm these settings against the current Cloudflare dashboard and the Pages documentation before production changes.

## Setup checklist

1. Connect `blareyofficial/Olyra` to a Cloudflare Pages project.
2. Select the intended production branch (the repository currently uses `main` in its links).
3. Configure the repository root as the static output and ensure Pages Functions are enabled.
4. Create a Cloudflare KV namespace for chat data and bind it as `CHAT_ROOMS`.
5. Create a separate Cloudflare KV namespace for Olyra URL short links and bind it as `URL_LINKS`.
6. Add `KLIPY_API_KEY` as a server-side environment variable/secret for GIF search.
7. Set bindings/secrets in both preview and production environments if both should work.
8. Deploy and test every page and API route listed in the [API reference](api-reference.md).
9. Confirm the deployed site origin is the intended canonical origin.

## Environment variables and bindings

| Name | Type | Required for | Notes |
|---|---|---|---|
| `CHAT_ROOMS` | Cloudflare KV namespace binding | Shared, persistent chat messages and attachment storage | Bind the chat namespace under this exact name |
| `URL_LINKS` | Cloudflare KV namespace binding | Olyra-owned short links and custom slugs | Create a separate namespace; keys use `slug:<slug>`; links do not expire automatically |
| `KLIPY_API_KEY` | Secret/environment variable | GIF search | Obtain from KLIPY; never commit the value |

Olyra URL cannot create native short links until `URL_LINKS` is configured. The API returns a clear configuration error rather than silently falling back to a third-party shortener.

## KV retention

The chat code requests a 24-hour TTL for room messages and attachment records. Message records use `room:<room-id>`; attachments use `chat-file:<room-id>:<file-id>`.

Olyra URL stores destination URLs under `slug:<slug>` in the separate `URL_LINKS` namespace without a TTL. Deleting a mapping requires deleting its KV key. Custom slug availability is checked before writing; Cloudflare KV is eventually consistent, so this check is not a transactional reservation under simultaneous requests.

Check KV permissions, namespace binding names, and preview/production configuration if records appear not to persist. Without the required KV binding, in-memory fallback is not appropriate for multi-instance production use.

## External services

- **KLIPY:** GIF search, called from a server-side proxy using `KLIPY_API_KEY`.
- **QRCode.js CDN:** browser-side QR rendering library used by the Olyra URL page. QR content is passed to the library in the browser, not to a QR image-generation API.
- **QR Server:** still used by the legacy `GET /tools/url/api?qrcode=yes` compatibility endpoint; the main Olyra URL page does not use it.
- **Cloudflare Pages:** hosts static assets and serverless functions.
- **Cloudflare KV:** stores chat payloads and Olyra URL slug mappings when configured.
- **Base44:** hosts the linked Search app.

External services can have their own availability, logging, rate limits, and privacy practices. Olyra cannot promise their behavior on their behalf. The QR-code library is loaded from a CDN; consider vendoring and pinning it locally before making a strict third-party-free privacy claim.

## Smoke tests after deployment

- [ ] Home page loads and shared CSS/logo assets resolve.
- [ ] `/tools/`, `/tools/search/`, `/tools/url/`, and `/tools/chat/` load.
- [ ] `POST /api/shorten` creates a native Olyra URL for a valid HTTP(S) destination.
- [ ] A requested custom slug is available at `https://olyra.env.pm/<slug>`.
- [ ] Reusing an existing custom slug returns `409`.
- [ ] Reserved paths and malformed slugs are rejected.
- [ ] Unknown root paths still return the normal 404 page.
- [ ] QR colour, background, size, and centre-logo controls update the preview.
- [ ] QR PNG export opens and scans correctly on multiple devices.
- [ ] Invalid URL input is rejected.
- [ ] Two clients can exchange encrypted messages in the same room.
- [ ] A shared chat invite opens the intended room.
- [ ] Chat attachments can be uploaded and downloaded while still encrypted at rest.
- [ ] GIF search works when `KLIPY_API_KEY` is configured and fails gracefully when not.
- [ ] `POST /api/games/space` returns updated bodies for a valid bounded request.
- [ ] Oversized and out-of-range simulation requests are rejected.

## Local preview

A plain static server is enough to inspect HTML and CSS, but it will not automatically execute Cloudflare Pages Functions. For full local testing of serverless routes, use the Cloudflare Pages development workflow (for example, Wrangler/Pages tooling) and configure local bindings/secrets as supported by the chosen version. No specific Wrangler version is pinned by this repository, so install and use a current compatible version and avoid committing local secret files.

## Rollback and release discipline

Before deploying a change that affects routes, encryption, storage, or game simulation, keep the change isolated and verify the API contract. Use Git history/Cloudflare deployment history to roll back a broken release. Never roll back by overwriting unrelated user changes or force-pushing shared history without explicit intent.
