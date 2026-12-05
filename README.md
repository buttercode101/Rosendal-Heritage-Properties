# Rosendal Heritage Properties Platform

An independent hospitality, guest-experience and destination-commerce platform for Rosendal Heritage Properties. This repository and its Cloudflare resources are separate from Rosendal Town. It does not bind the earlier `rosendal-heritage-enquiries` KV namespace or `rosendal-heritage-media` bucket.

## Product, not just a brochure site

The public property collection is an acquisition and discovery surface. The product itself is the connected operating system behind a stay:

- **Commercial pipeline:** enquiries, quotes, host-controlled stages and saved-trip attribution.
- **Property operations:** housekeeping, maintenance, arrival, departure and general tasks with assignment, priority and due dates.
- **Guest journeys:** private, token-protected guest portals with approved arrival instructions, house information and guest-service requests; completing or cancelling a journey revokes its guest link.
- **Destination commerce:** a public guest-facing experience catalogue backed by partner records, permission status, draft/published controls and booking-mode metadata. A partner listing stays private until the host records approval evidence and explicitly approves publication; guest enquiries can be attributed to the approved experience.
- **Trip planning:** a guest can save a persistent itinerary, share a private trip URL and continue into an enquiry linked to that itinerary.
- **Governance:** audit events for material guest and host actions.

The host workspace is called **Field Office**. It is an authenticated application, not the old enquiry-only admin page.

## Application routes

| Route | Purpose |
|---|---|
| `/` | Public stay discovery and trip planning |
| `/stays/{slug}` | Property detail |
| `/operations` | Private Field Office application |
| `/experiences` | Public catalogue of partner-approved local experiences |
| `/trip/{48-character-token}` | Private, shareable saved itinerary |
| `/journey/{48-character-token}` | Private guest journey portal |
| `/enquire?house=...` | Prefilled stay enquiry |
| `/studio` | Legacy path redirected to `/operations` |
| `/api/health` | Worker and platform-storage health |
| `/api/properties` | Public property index |
| `POST /api/enquiries` | Validated guest enquiry, persisted in platform SQLite and attributed to a saved trip or approved experience |
| `GET /api/platform/public/experiences` | Public approved-only partner catalogue |
| `/api/platform/overview` | Authenticated operating metrics |
| `/api/platform/operations` | Authenticated enquiries, tasks, guest requests and registers |
| `/api/platform/itineraries` | Create and retrieve saved itineraries |
| `/api/platform/guest-journeys` | Create and retrieve private guest journeys |
| `/api/platform/tasks` | Create and update operations tasks |
| `/api/platform/experiences` | Create partner drafts and manage permission/publication |
| `/api/platform/audit` | Authenticated activity history |

## Cloudflare architecture

- **Workers:** application/API runtime.
- **SQLite-backed Durable Object:** isolated relational platform store for properties, experiences, itineraries, enquiries, guest journeys, guest requests, operations tasks, audit events and transactional request throttling/login protection. It provides strongly consistent storage for the single-property operator workflow; there is no KV runtime binding.
- **R2:** property media cache and authenticated uploads.
- **PWA:** installable public discovery surface; private host and guest routes are not indexed.

The account currently has ten D1 databases already allocated to other projects. This product does not reuse another product's database. Its own SQLite Durable Object namespace was provisioned for this platform.

## Data and booking truth

- Property names and source links are bootstrapped from the public property collection. The operational records start in `review_required`; capacity and nightly rates are intentionally blank until the host verifies them.
- Experience/partner records start as unpublished drafts with permission pending. No business ownership, partnership, booking right, availability or commercial terms are implied.
- An enquiry is not a reservation. There is no live PMS/channel-manager connection, inventory synchronisation, payment/deposit flow or automatic booking confirmation.
- Do not mark a stay as `booking_confirmed` until the host has verified it in the actual booking system.
- No outbound email or WhatsApp delivery is wired yet.

## Deployment

- Worker: `rosendal-heritage-properties`
- Preview: https://rosendal-heritage-properties.buttercoder-dev.workers.dev
- The earlier product-specific KV namespace is no longer bound; request throttling now uses the platform SQLite database.
- Worker-owned R2 bucket: `rosendal-heritage-properties-media`
- Worker-owned source archive bucket: `rosendal-heritage-properties-source` (not bound to request handling)
- Worker-owned Durable Object class: `HeritagePlatformStore` (SQLite)
- Secret binding: `ADMIN_TOKEN`

Do not copy credentials into source control or reuse resources from another product.

## Development and verification

```sh
npm install
npx playwright install chromium
npm run dev
npm run check
npm test
npm run test:browser
npm run deploy
```

The CI workflow checks module syntax, embedded browser scripts, isolated SQLite and authenticated Field Office browser workflows, deployed API/route smoke tests and live Playwright responsive browser coverage. Run 179 passed against Worker version 23; the guest-link revocation UI follow-up is on version 25 and is being retested.

## Remaining launch gates

1. Confirm property content, capacities, rates, house rules and photo usage rights with the client.
2. Identify the existing PMS/channel manager and integrate it before any live availability or booking claim.
3. Obtain documented partner permissions and commercial terms before publishing destination experiences.
4. Configure approved transactional email/WhatsApp delivery, POPIA notice, retention/deletion policy and staff identity/RBAC before handling real guest traffic.
5. Connect and verify the production domain and DNS/TLS.

See `docs/release-verification.md` for the current evidence and limitations.
