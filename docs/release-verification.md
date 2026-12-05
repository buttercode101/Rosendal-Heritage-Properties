# Release verification

Last checked: 2026-12-05

## Product boundary

- PASS — dedicated repository: `buttercode101/Rosendal-Heritage-Properties`.
- PASS — dedicated Worker: `rosendal-heritage-properties`.
- PASS — dedicated enquiry KV namespace and media R2 bucket are bound to that Worker.
- PASS — the deployed Worker does not depend on the separate `rosendal-heritage-platform` Worker.
- PASS — source and product documentation contain no Rosendal Town code or imports.

## Source and handler checks

- PASS — Worker source parses.
- PASS — public and private inline scripts parse.
- PASS — Wrangler configuration parses.
- PASS — smoke-test and browser-test source files parse.
- PASS — executed the actual Worker handler with isolated mock KV/R2 bindings:
  - health response and storage binding presence;
  - six property records;
  - homepage, shareable itinerary route, printable plan controls and property detail response;
  - noindex headers and crawl exclusions for personalised plan and enquiry URLs;
  - private desk markup and search controls;
  - unauthenticated inbox rejection;
  - invalid enquiry and invalid pet preference rejection;
  - valid enquiry persistence;
  - admin authentication, inbox retrieval and status update;
  - invalid status rejection;
  - failed-login throttling.

The isolated handler test validates application logic, not the live Cloudflare network, actual R2 image fetches or real browser rendering.

## Cloudflare release

- PASS — Worker version 10 uploaded successfully.
- PASS — version 10 is receiving 100% of Worker traffic.
- PASS — `ADMIN_TOKEN` secret binding retained.
- PASS — dedicated `ENQUIRIES` KV binding retained.
- PASS — dedicated `MEDIA` R2 binding retained.
- Preview URL: https://rosendal-heritage-properties.buttercoder-dev.workers.dev

## Production launch gates

- BLOCKED — custom domain is not connected. The target domain's zone is not present in the connected Cloudflare account; do not change the existing domain's DNS or nameservers without the owner's approval.
- BLOCKED — live browser QA and screenshots have not been completed. The browser-rendering service was rate-limited during this verification window. The committed Playwright suite covers 1120px, 768px, 390px, 375px and 320px, plus planner, enquiry handoff, navigation and private desk gating, but it has not yet been executed in a live browser.
- BLOCKED — automatic host email/WhatsApp notifications are not configured. The current enquiry is saved to the private inbox; it is not automatically sent to a host.
- BLOCKED — live availability and booking confirmation are not implemented. Confirm the existing PMS/channel manager and integrate it before presenting real availability or confirmed reservations.
- BLOCKED — client approval is still required for final brand direction, copy, property capacities, pet policies, photographs and image reuse rights.
- BLOCKED — client approval is still required for the POPIA notice, retention period and team access policy.

## Booking truth

The guest-facing flow is an enquiry request, not a booking. It does not reserve dates, check live inventory, take payment or promise host response times. Keep those boundaries visible until the relevant integrations and client approvals are complete.
