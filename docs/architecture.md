# Architecture and repository map

## High-level architecture

Olyra is currently a **static-first web application with serverless endpoints**.

```text
Browser
  ├── /                    → index.html + styles.css + brands.css
  ├── /tools/               → tool index
  │    ├── /search/         → link to external Base44 application
  │    ├── /url/            → native short-link form + browser QR customization
  │    └── /chat/           → browser encryption + chat UI
  ├── /<slug>               → URL_LINKS KV lookup + HTTP redirect
  ├── /games/               → game library + Canvas 2D rendering
  └── /api/...              → Cloudflare Pages Functions
        ├── /api/shorten
        ├── /api/chat
        ├── /api/chat/share
        ├── /api/chat/file
        ├── /api/chat/klipy
        └── /api/games/space
```

The root catch-all Pages Function calls `context.next()` first so existing static assets and routes retain priority. Only unresolved single-segment paths are checked as short-link slugs.

## Technology choices

### Frontend
- Semantic HTML pages are the entry points.
- CSS handles layout, responsive behavior, themes, and component styling.
- Browser JavaScript handles forms, encryption, chat polling, QR customization, and rendering.
- Olyra URL uses QRCode.js in the browser for QR rendering; colours, size, and an optional centre logo are applied client-side.
- The game library uses the Canvas 2D API plus DOM-based controls.
- The chat uses the browser Web Crypto API for AES-GCM encryption.

No frontend framework such as React or Vue, package manager, bundler, or transpilation step is declared in the root project files inspected. Avoid adding instructions that assume one exists unless the repository changes.

### Server-side
Cloudflare Pages Functions provide server-side request validation, URL slug creation and redirects, external API calls, encrypted-payload storage, and simulation calculations. Functions use standard Web APIs such as `Request`, `Response`, `URL`, `fetch`, and `crypto`.

## Storage
- `CHAT_ROOMS` stores chat room messages and encrypted attachment payloads. Chat message records use `room:<room-id>`; encrypted attachments use `chat-file:<room-id>:<file-id>`.
- `URL_LINKS` stores Olyra URL mappings as `slug:<slug>` → destination URL. Mappings have no automatic expiration and require a separate KV namespace binding.
- Without the relevant KV binding, in-memory fallbacks are not durable and are not shared across worker instances.

## External services
- **KLIPY:** GIF search, called from a server-side proxy using `KLIPY_API_KEY`.
- **QRCode.js CDN:** browser-side QR rendering library. The QR destination is passed to the browser library rather than a QR image API. The library itself is loaded from a CDN.
- **Cloudflare Pages:** hosts static assets and serverless functions.
- **Cloudflare KV:** stores encrypted chat payloads and Olyra URL slug mappings when configured.
- **Base44:** hosts the linked Search app.

External services can have their own availability, logging, rate limits, and privacy practices. Olyra cannot promise their behavior on their behalf.

## Repository layout

```text
/
├── docs/                       # Project documentation
├── founders/
│   └── index.html              # Founder information page
├── functions/
│   ├── [[path]].js             # Root-level Olyra URL redirects
│   └── api/
│       ├── shorten.js          # Native Olyra URL creation
│       ├── chat.js             # Encrypted room message endpoint
│       ├── chat/
│       │   ├── share.js        # Short invite-link creation
│       │   ├── file.js         # Encrypted attachment storage
│       │   └── klipy.js        # GIF-search proxy
│       └── games/
│           └── space.js        # Bounded 2D gravity simulation
├── games/
├── tools/
│   ├── chat/index.html
│   ├── search/index.html
│   └── url/
│       ├── index.html          # Shortener + QR customization UI
│       └── api.js              # Optional URL API route under /tools/url/api
├── index.html
├── styles.css
├── brands.css
└── OlyraLogo.svg
```

This is a map of known important files, not an exhaustive listing of every asset or founder file. Check the repository itself for the current full tree.

## Request flows

### Olyra URL
1. The browser submits a destination URL and optional custom slug to `POST /api/shorten`.
2. The function validates the HTTP(S) destination and slug.
3. It checks the `URL_LINKS` KV namespace for slug availability and stores the destination under `slug:<slug>`.
4. The browser displays the native Olyra URL.
5. The browser renders a customizable QR code locally, with optional Olyra logo overlay, and exports it as PNG.
6. A visit to `/<slug>` reaches the catch-all Pages Function, which checks KV and redirects to the stored destination.

KV is eventually consistent; checking a slug before writing does not provide a transactional reservation under simultaneous competing requests.

### Chat messages
1. A room is identified by a random room ID.
2. The browser generates/holds a room key and encrypts message data using AES-GCM.
3. The browser sends the room ID plus ciphertext and IV to `/api/chat`.
4. The server stores the encrypted record in KV with a 24-hour TTL when KV is configured.
5. Clients poll for records newer than their last received message and decrypt them locally.

### Attachments
1. The browser encrypts a file before upload.
2. The file endpoint validates the room ID, IV, and encoded ciphertext shape.
3. It assigns a random file identifier and stores the encrypted payload with a 24-hour TTL.
4. Authorized room clients retrieve the ciphertext and decrypt it in their browser.

### Gravity simulation
1. The game sends a JSON request to `POST /api/games/space`.
2. The endpoint enforces request-size, object-count, mass, coordinate, velocity, gravity, and integration-step bounds.
3. It performs a limited 2D numerical integration and calculates kinetic, potential, and total energy values.
4. The response returns updated bodies and summary statistics.

## Architectural boundaries

Keep the browser responsible for presentation and user interaction; keep server functions responsible for validating requests and handling shared services. Never trust client-provided values simply because the normal UI would not send them. Server-side validation must remain authoritative.
