# Release verification

Last checked: 2026-12-05

## Product boundary

- PASS — dedicated repository: `buttercode101/Rosendal-Heritage-Properties`.
- PASS — dedicated Cloudflare Worker: `rosendal-heritage-properties`.
- PASS — dedicated KV namespace and R2 bucket are bound to this Worker.
- PASS — dedicated SQLite Durable Object namespace `HeritagePlatformStore` is provisioned for this Worker.
- PASS — no code imports, shared components, data stores or deployment dependencies from Rosendal Town.
- PASS — the old enquiry-only `/studio` page has been removed; `/studio` redirects to the new `/operations` application.

## Product implementation

- PASS — transactional data model exists for properties, experiences, itineraries, enquiries, guest journeys, guest requests, operations tasks and audit events.
- PASS — public guest trip creation/retrieval API is implemented; the shareable trip page links back to an enquiry.
- PASS — host Field Office modules are implemented for overview, enquiries/quotes, operations tasks, guest requests, guest journeys, property governance, partner experiences and audit history.
- PASS — guest journey portal is implemented with private access tokens and guest service-request submission.
- PASS — experience records start unpublished with permission pending; publication requires an explicit approved permission state.
- PASS — property records bootstrap with names and source URLs only. Capacity and nightly rates are blank until host verification.
- PASS — booking statuses distinguish host confirmation from a booking confirmed in the actual booking system.
- PASS — KV is retained for rate limiting/login-failure counters, not business-record storage.
- BLOCKED — no live PMS/channel-manager connection, inventory synchronisation, payment/deposit flow or automatic booking confirmation.
- BLOCKED — no outbound email/WhatsApp delivery is wired.
- BLOCKED — partner ownership, permissions and commercial terms are not yet verified.

## Source checks

- PASS — Worker entry module syntax.
- PASS — public UI, Field Office UI, saved-trip UI and guest-journey UI module syntax.
- PASS — embedded browser scripts parse.
- PASS — smoke and Playwright test source files parse.
- PASS — Wrangler configuration parses.
- PASS — GitHub Actions run 104 completed all static checks successfully before reaching its deployed smoke test.

## Cloudflare deployment

- PASS — Worker version 12 uploaded.
- PASS — version 12 receives 100% of Worker traffic.
- PASS — `ADMIN_TOKEN` secret binding retained without placing its value in source.
- PASS — dedicated `ENQUIRIES` KV binding retained for abuse controls.
- PASS — dedicated `MEDIA` R2 binding retained.
- PASS — Durable Object namespace `rosendal-heritage-properties_HeritagePlatformStore` created with SQLite storage.
- PASS — Durable Object SQL query confirmed all ten expected application tables are present.
- PASS — namespace is unique to this Worker; no other product's D1 database or storage namespace was reused.
- Preview: https://rosendal-heritage-properties.buttercoder-dev.workers.dev

## Verification limitations

- The most recent GitHub smoke run at 18:00:05 failed because it reached the preview before version 12 was deployed at 18:00:23; the health response therefore did not yet contain the new platform database field. This is a deployment-order failure, not a passing live smoke test.
- PASS — the database namespace and schema were verified through Cloudflare's Durable Object SQL query API after deployment.
- NOT YET VERIFIED — actual HTTP health response and end-to-end requests against the deployed Worker.
- NOT YET VERIFIED — authenticated Field Office workflows through a real browser.
- NOT YET VERIFIED — Playwright responsive screenshots and live browser rendering. The browser-rendering service previously returned a rate limit, and the public preview URL was not accessible through the web viewer.
- Source checks and database schema verification are not substitutes for live browser and end-to-end tests.

## Production launch gates

- BLOCKED — custom domain is not connected. The target domain's zone is not present in the connected Cloudflare account; do not change DNS or nameservers without the owner's approval.
- BLOCKED — host/team identity and role-based access controls need implementation before multiple staff members use the platform.
- BLOCKED — client approval is required for property content, capacities, rates, house rules, photography and image reuse rights.
- BLOCKED — identify the existing PMS/channel manager and integrate it before displaying live availability or confirming bookings.
- BLOCKED — obtain explicit partner permissions and commercial terms before publishing destination experiences.
- BLOCKED — configure transactional email/WhatsApp delivery and test delivery/opt-out behaviour.
- BLOCKED — approve POPIA notice, data retention/deletion and operator access policies.
- BLOCKED — complete live browser QA across desktop and 320/375/390/768/1120px breakpoints.

## Booking truth

A guest enquiry is not a reservation. The platform does not currently check live inventory, hold dates, take payment or guarantee a host response time. Do not label a stay as booked until it is confirmed in the actual booking system.
