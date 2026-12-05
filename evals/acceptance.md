# Rosendal Heritage Properties — acceptance suite

## Public discovery
- [ ] Build a weekend plan from a selected house, dates, guest count and optional village ideas.
- [ ] Copy a shareable enquiry link and confirm its house, dates, guest count and selected ideas prefill the enquiry form.
- [ ] Homepage loads at desktop and mobile sizes with no horizontal overflow.
- [ ] Navigation anchors work; mobile menu opens, closes and updates aria-expanded.
- [ ] All six cards show the correct property-specific image, facts and detail URL.
- [ ] Filters show all, 2–4 guests, 5–8 guests and larger-group categories correctly.
- [x] Every property detail route returns the matching house content and photograph.
- [ ] All outbound village-business links open the official listing in a new tab.
- [ ] Images have meaningful alt text; lazy loading is enabled below the fold.
- [ ] Reduced-motion preference is respected.

## Enquiry workflow
- [ ] Planner-generated enquiry pre-fills the house, dates, guest count and planning notes.
- [ ] Valid request returns 201 with a reference and stores one record.
- [x] Missing name, invalid email, invalid phone, unknown property, invalid date, departure <= arrival and guest count outside 1–12 are rejected.
- [x] Selected-house guest count above published capacity is rejected except The Post Office.
- [ ] Honeypot submissions do not create a visible enquiry.
- [ ] Four-per-minute source-IP rate limit is enforced.
- [ ] Confirmation explicitly says enquiry received, not booking confirmed.
- [ ] Host inbox shows the request and all submitted details.
- [ ] Status changes persist and update counts.
- [ ] Unauthenticated inbox and status updates return 401.

## Security
- [ ] Admin secret exists only as a Worker secret; it is never rendered to the browser.
- [ ] Guest text is rendered with textContent in the host inbox.
- [ ] Uploads require admin auth, JPG/PNG/WebP and <= 8 MB.
- [ ] Media key traversal and unexpected key formats return 404.
- [ ] API responses do not expose stored enquiry records publicly.
- [ ] CSP restricts scripts, fonts, images, frames and connections.

## Production readiness
- [ ] Production hostname and HTTPS verified.
- [ ] Real transactional notification sent and delivery confirmed.
- [ ] PMS/channel-manager integration verified before live availability claims.
- [ ] Client-approved POPIA notice, retention and data access policy in place.
- [ ] Browser E2E: 1440px, 768px, 390px, 320px; keyboard and touch interactions.
