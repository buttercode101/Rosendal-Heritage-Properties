# Rosendal Heritage Properties

A standalone hospitality and heritage experience for Rosendal, Eastern Free State.

## Release verification

See [`docs/release-verification.md`](docs/release-verification.md) for the tested release state and explicit production launch gates.

## Product boundary

This is an independent product with its own source repository, Cloudflare Worker, KV namespace, R2 bucket, secrets and release lifecycle. It has no shared code, assets, styles, business logic, credentials, databases or deployment dependencies with Rosendal Town.

## Design

The original independent visual system is documented in [`docs/brand-system.md`](docs/brand-system.md). It uses a charcoal, vermilion and paper palette, architectural editorial composition, and distinct sans/serif/mono typography. It is not based on Rosendal Town.

## Stack

- Cloudflare Worker (ES modules)
- Cloudflare KV for enquiry records and rate limiting (eventually consistent; not a booking ledger)
- Cloudflare R2 for admin-authenticated media uploads and cached first-party delivery of seven public-source property images (reuse approval remains outstanding)
- Vanilla HTML/CSS/JS, mobile-first, installable PWA
- No framework/runtime subscription and no forced guest account

## Routes

- `/` — editorial collection homepage
- `/stays/{slug}` — individual house detail pages
- Homepage weekend planner — build a personalised, printable stay outline and copy a shareable itinerary link
- `/plan?...` — shareable itinerary restored from its URL
- `/enquire?house=...` — direct, prefilled enquiry handoff
- `/robots.txt`, `/sitemap.xml`, `/manifest.webmanifest`, `/sw.js` — discovery and PWA support
- `/studio` — private host enquiry desk with searchable/filterable enquiries, status management, filtered CSV export and sign-out
- `/api/health`, `/api/properties`
- `POST /api/enquiries`
- `POST /api/admin/session`
- `GET /api/admin/enquiries`
- `PATCH /api/admin/enquiries/{reference}`
- `POST /api/admin/media`
- `GET /media/public/{filename}` — allowlisted source images cached in the dedicated R2 bucket
- `GET /media/{key}`

## Booking truth

The public form submits an enquiry only. It does not read live inventory, reserve dates, confirm a booking, take payment or send an automatic host notification. Confirm availability and terms directly with the host. Integrate the actual PMS/channel manager before offering live booking.

## Client content

The six accommodation descriptions and their imagery are sourced from the existing Rosendal Heritage Properties public property pages. Capacity is shown as 10+ for The Post Office (page text), 6 for The Bank, 4 for Field Cabin, 4 for Heita House, 8 for Nagmaal House and 6 for Black Swan. Reconfirm all published copy, capacities, pet policies, photos and usage rights with the client before production.

Village businesses are linked as independent places described by the current public website. No ownership, partner status, opening hours or availability is implied.

## Cloudflare deployment

- Worker: `rosendal-heritage-properties`
- Preview: https://rosendal-heritage-properties.buttercoder-dev.workers.dev
- KV namespace: `rosendal-heritage-properties-enquiries`
- R2 media bucket: `rosendal-heritage-properties-media`
- R2 source archive: `rosendal-heritage-properties-source`
- Secret binding: `ADMIN_TOKEN`

These resources were created specifically for this product. The earlier `rosendal-heritage-platform` Worker and its separate resources are not dependencies of this deployment. The deployed Worker is on version 11.

## Development

Install the pinned project dependencies and use the project's scripts:

```sh
npm install
npm run dev
npm run deploy
npm run check
npm test
npm run test:browser
```

Do not commit production secrets. Do not point this project at another product's resources.

## Outstanding before production

- Connect the client's production domain and verify DNS/TLS.
- Confirm the client approved brand direction, copy and photography.
- Connect a transactional email/WhatsApp provider and verify delivery.
- Confirm existing PMS/channel manager and integrate before live availability.
- Approve POPIA notice, data retention and operator access policy.
- Execute browser-based end-to-end QA on desktop, 1120px, 768px, 390px, 375px and 320px viewports; source syntax checks have passed, but live browser execution remains outstanding.
