# Release verification

Last checked: 2026-12-05

## Product boundary

- PASS — dedicated repository: `buttercode101/Rosendal-Heritage-Properties`.
- PASS — dedicated Cloudflare Worker: `rosendal-heritage-properties`.
- PASS — dedicated R2 bucket `rosendal-heritage-properties-media` is bound to this Worker.
- PASS — no KV namespace is bound; public request throttling and admin login limits use the product's SQLite Durable Object.
- PASS — the Worker does not bind `rosendal-heritage-enquiries`, `rosendal-heritage-properties-enquiries` or `rosendal-heritage-media`.
- PASS — dedicated SQLite Durable Object namespace `HeritagePlatformStore` is provisioned for this Worker.
- PASS — no code imports, shared components, data stores or deployment dependencies from Rosendal Town.
- PASS — the old enquiry-only `/studio` page has been removed; `/studio` redirects to the new `/operations` application.

## Product implementation

- PASS — transactional data model exists for properties, experiences, itineraries, enquiries, guest journeys, guest requests, operations tasks and audit events.
- PASS — public guest trip creation/retrieval API is implemented; the shareable trip page links back to an enquiry.
- PASS — public experiences catalogue returns only partner-approved, published listings; enquiries can carry an experience reference into the host pipeline.
- PASS — host Field Office modules are implemented for overview, enquiries/quotes, operations tasks, guest requests, guest journeys, property governance, partner experiences and audit history.
- PASS — guest journey portal is implemented with private access tokens and guest service-request submission; completed/cancelled journeys revoke guest access and reject new requests.
- PASS — experience records start unpublished with permission pending; publication requires explicit approval plus a recorded evidence reference.
- PASS — experience records store approval evidence and approval timestamp; public catalogue queries exclude listings without evidence.
- PASS — production enquiry schema has an additive `experience_id` field; existing records remain intact.
- PASS — production experience schema has additive `permission_evidence` and `permission_approved_at` fields; existing records remain intact.
- PASS — property records bootstrap with names and source URLs only. Capacity and nightly rates are blank until host verification.
- PASS — booking statuses distinguish host confirmation from a booking confirmed in the actual booking system.
- PASS — no KV runtime binding or KV-backed business records remain.
- BLOCKED — no live PMS/channel-manager connection, inventory synchronisation, payment/deposit flow or automatic booking confirmation.
- BLOCKED — no outbound email/WhatsApp delivery is wired.
- BLOCKED — partner ownership, permissions and commercial terms are not yet verified.

## Source checks

- PASS — Worker entry module syntax.
- PASS — public UI, Field Office UI, saved-trip UI and guest-journey UI module syntax.
- PASS — embedded browser scripts parse.
- PASS — smoke and Playwright test source files parse.
- PASS — Wrangler configuration parses.
- PASS — GitHub Actions run 179 passed against Worker version 23. Version 25 adds a host-facing guest-link revocation message and is awaiting its own full CI/browser run.

## Cloudflare deployment

- PASS — Worker version 25 uploaded.
- PASS — version 25 receives 100% of Worker traffic.
- PASS — `ADMIN_TOKEN` secret binding retained without placing its value in source.
- PASS — request throttling and login protection are handled transactionally in the product-owned SQLite Durable Object; no KV binding is required.
- PASS — dedicated `MEDIA` R2 binding retained.
- PASS — Durable Object namespace `rosendal-heritage-properties_HeritagePlatformStore` created with SQLite storage.
- PASS — separate source archive bucket `rosendal-heritage-properties-source` is product-owned and not used as a shared runtime dependency.
- PASS — Durable Object SQL query confirmed all ten expected application tables are present.
- PASS — namespace is unique to this Worker; no other product's D1 database or storage namespace was reused.
- Preview: https://rosendal-heritage-properties.buttercoder-dev.workers.dev

## Verification limitations

- PASS — deployed smoke suite: health, platform storage, property register, unauthorised-access controls, private Field Office shell, trip and guest-journey routes, direct enquiry handoff and no false capacity/pet-policy claims.
- PASS — local SQLite end-to-end suite: authentication, property publication safeguards, saved trip, enquiry attribution and quote, operations tasks, guest journey, guest request, partner approval gate and audit history.
- PASS — Durable Object SQL query confirms the six bootstrapped property records remain in review-required state with capacity and nightly rate blank; no test guest records were written to production.
- FIXED IN VERSION 16 — shareable-plan deep links now accept canonical checkbox values and visible labels.
- FIXED IN VERSION 18 — final deployed review found one remaining single-element selector in the deep-link restoration path; it now uses the collection selector.
- PASS — local E2E includes authenticated Field Office browser workflows, public experience publication, experience-attributed enquiries, guest-facing catalogue rendering, journey status management and exact-once audit rendering.
- PASS — deployed smoke suite completed against the live Cloudflare Worker.
- PASS — Playwright browser suite completed against the live preview, including 320/375/390/768/1120px breakpoints and direct enquiry deep links.
- PASS — authenticated Field Office screenshots reviewed at desktop and mobile sizes.
- Source checks and schema inspection are not substitutes for final browser QA.

## Production launch gates

- BLOCKED — custom domain is not connected. The target domain's zone is not present in the connected Cloudflare account; do not change DNS or nameservers without the owner's approval.
- BLOCKED — host/team identity and role-based access controls need implementation before multiple staff members use the platform.
- BLOCKED — client approval is required for property content, capacities, rates, house rules, photography and image reuse rights.
- BLOCKED — identify the existing PMS/channel manager and integrate it before displaying live availability or confirming bookings.
- BLOCKED — obtain explicit partner permissions and commercial terms before publishing destination experiences.
- BLOCKED — configure transactional email/WhatsApp delivery and test delivery/opt-out behaviour.
- BLOCKED — approve POPIA notice, data retention/deletion and operator access policies.
- PASS — live browser QA across desktop and 320/375/390/768/1120px breakpoints; production business-data and integration gates remain separate.

## Booking truth

A guest enquiry is not a reservation. The platform does not currently check live inventory, hold dates, take payment or guarantee a host response time. Do not label a stay as booked until it is confirmed in the actual booking system.
