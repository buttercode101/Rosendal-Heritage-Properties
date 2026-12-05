import assert from "node:assert/strict";

const base = process.env.PREVIEW_URL || "https://rosendal-heritage-properties.buttercoder-dev.workers.dev";
async function get(path) {
  const response = await fetch(base + path, { redirect: "follow" });
  return { response, text: await response.text() };
}
const health = await get("/api/health");
assert.equal(health.response.status, 200, "health endpoint");
assert.equal(JSON.parse(health.text).service, "rosendal-heritage-properties");
assert.equal(JSON.parse(health.text).storage.enquiries, true);
assert.equal(JSON.parse(health.text).platform.storage, "sqlite-durable-object", "transactional platform database is online");
assert.equal(JSON.parse(health.text).storage.media, true);

const properties = await get("/api/properties");
assert.equal(properties.response.status, 200);
const list = JSON.parse(properties.text).properties;
assert.equal(list.length, 6, "six published stays");
assert.deepEqual(list.map(x => x.slug), ["post-office","the-bank","field-cabin","heita-house","nagmaal-house","black-swan"]);
assert.ok(list.every(x => x.capacity === null), "unverified property capacities are not exposed as facts");
assert.ok(list.every(x => x.capacityLabel === "Confirm with host"), "capacity is explicitly left for host confirmation");

const home = await get("/");
assert.equal(home.response.status, 200);
assert.match(home.response.headers.get("content-type") || "", /text\/html/);
for (const name of ["The Post Office","The Bank","Field Cabin","Heita House","Nagmaal House","Black Swan"]) {
  assert.ok(home.text.includes(name), "homepage includes " + name);
}
assert.ok(home.text.includes("Come for"), "new homepage hero is deployed");
assert.ok(home.text.includes("Build my Rosendal plan"), "interactive weekend planner is deployed");
assert.ok(home.text.includes("Create shareable trip link"), "shareable plan link action is deployed");
assert.ok(home.text.includes("Print / save PDF"), "printable itinerary action is deployed");
assert.ok(home.text.includes("Plan a stay"), "planner is reachable from primary navigation");
assert.ok(home.text.includes('href="/experiences"'), "public destination experiences have their own route");
assert.ok(home.text.includes("Capacity on request"), "public property cards do not invent occupancy limits");
assert.ok(!home.text.includes("Pet friendly"), "public property cards do not assert unapproved pet policies");
assert.ok(home.text.includes("#e14f36"), "new vermilion identity is deployed");

for (const [slug,title] of [
  ["post-office","The Post Office"],["the-bank","The Bank"],["field-cabin","Field Cabin"],
  ["heita-house","Heita House"],["nagmaal-house","Nagmaal House"],["black-swan","Black Swan"]
]) {
  const page = await get("/stays/" + slug);
  assert.equal(page.response.status, 200, slug + " detail page");
  assert.ok(page.text.includes(title), slug + " correct title");
  assert.ok(page.text.includes("/media/public/"), slug + " detail image uses the first-party media route");
}

const experiencesPage = await get("/experiences");
assert.equal(experiencesPage.response.status, 200);
assert.ok(experiencesPage.text.includes("Partner-approved experiences"), "public partner catalogue is explicit about approvals");
assert.ok(experiencesPage.text.includes("only publish listings"), "unapproved partner details are not promised publicly");
const publicExperiences = await get("/api/platform/public/experiences");
assert.equal(publicExperiences.response.status, 200);
assert.deepEqual(JSON.parse(publicExperiences.text).experiences, [], "unapproved experience drafts stay private");
const operations = await get("/operations");
assert.equal(operations.response.status, 200);
assert.ok(operations.text.includes("Field Office"), "standalone host operations application");
assert.ok(operations.text.includes("Enquiries & quotes"), "commercial pipeline module");
assert.ok(operations.text.includes("Operations board"), "property operations module");
assert.ok(operations.text.includes("Guest journeys"), "private guest journey module");
assert.ok(operations.text.includes("Experiences & partners"), "partner commerce module");
assert.ok(operations.text.includes('name="robots" content="noindex,nofollow"'), "operations workspace is not indexed");
assert.ok(operations.text.includes('id="loginview"'), "host login is shown before authentication");
assert.ok(operations.text.includes('id="page-enquiries"'), "enquiry pipeline view exists");
assert.ok(operations.text.includes('id="page-tasks"'), "operations board view exists");
assert.ok(operations.text.includes('id="page-journeys"'), "guest journey management view exists");
assert.ok(operations.text.includes('id="page-experiences"'), "partner experience management view exists");
const oldStudio = await fetch(base + "/studio", {redirect:"manual"});
assert.equal(oldStudio.status,308,"legacy studio route redirects to the platform");
assert.match(oldStudio.headers.get("location")||"",/\/operations$/);
const unauthorisedOverview = await get("/api/platform/overview");
assert.equal(unauthorisedOverview.response.status,401,"platform operations require host authentication");
const missingTrip = await get("/api/platform/itineraries/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
assert.equal(missingTrip.response.status,404,"unknown shared itineraries are not exposed");
const tripShell = await get("/trip/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
assert.equal(tripShell.response.status,200,"shareable trip experience shell");
assert.ok(tripShell.text.includes("Your Rosendal trip"));
const journeyShell = await get("/journey/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb");
assert.equal(journeyShell.response.status,200,"private guest journey shell");
assert.ok(journeyShell.text.includes("Ask your host team"));
const directEnquiry = await get("/enquire?house=The%20Bank");
assert.equal(directEnquiry.response.status, 200, "direct enquiry handoff route");
assert.match(directEnquiry.response.headers.get("x-robots-tag") || "", /noindex/, "prefilled enquiry URLs are not indexed");
assert.ok(directEnquiry.text.includes("updateDepartureMinimum"), "direct enquiry prefill updates date constraints");
const sharedPlan = await get("/plan?house=The%20Bank&arrival=2027-01-10&departure=2027-01-12&guests=2&idea=Wine%20bar");
assert.equal(sharedPlan.response.status, 200, "shareable itinerary route");
assert.match(sharedPlan.response.headers.get("x-robots-tag") || "", /noindex/, "personal itinerary URLs are not indexed");
assert.ok(sharedPlan.text.includes("Create shareable trip link"), "shareable itinerary controls are present");
assert.ok(sharedPlan.text.includes("Print / save PDF"), "printable itinerary control is present");

const protectedInbox = await get("/api/admin/enquiries");
assert.equal(protectedInbox.response.status, 401, "admin inbox rejects unauthenticated requests");
const protectedUpdate = await fetch(base + "/api/admin/enquiries/AAAAAAAAAA", {
  method: "PATCH", headers: {"content-type":"application/json"}, body: JSON.stringify({status:"closed"})
});
assert.equal(protectedUpdate.status, 401, "status updates reject unauthenticated requests");

const invalid = await fetch(base + "/api/enquiries", {
  method: "POST", headers: {"content-type":"application/json"},
  body: JSON.stringify({name:"QA"})
});
assert.equal(invalid.status, 422, "invalid enquiry rejected without writing a record");

const honeypot = await fetch(base + "/api/enquiries", {
  method: "POST", headers: {"content-type":"application/json"},
  body: JSON.stringify({website:"https://spam.example"})
});
assert.equal(honeypot.status, 201, "honeypot submissions are silently accepted");
assert.equal(JSON.parse(await honeypot.text()).reference, "", "honeypot submission creates no enquiry reference");

const manifest = await get("/manifest.webmanifest");
assert.equal(manifest.response.status, 200);
assert.equal(JSON.parse(manifest.text).name, "Rosendal Heritage Properties");
for (const asset of ["post-office.jpg","the-bank.jpg","field-cabin.jpg","heita-house.jpg","nagmaal-house.jpg","black-swan.png","postoffice-map.jpg"]) {
  const image = await fetch(base + "/media/public/" + asset);
  assert.equal(image.status,200,"R2 image route " + asset);
  assert.match(image.headers.get("content-type") || "",/^image\//,"image content type " + asset);
  const bytes = await image.arrayBuffer();
  assert.ok(bytes.byteLength > 1000,"image bytes cached " + asset);
}
const serviceWorker = await get("/sw.js");
assert.equal(serviceWorker.response.status, 200);
assert.ok(serviceWorker.text.includes("rosendal-heritage-v1"));

const robots = await get("/robots.txt");
assert.equal(robots.response.status, 200);
assert.match(robots.response.headers.get("content-type") || "", /text\/plain/);
assert.ok(robots.text.includes("Disallow: /operations"));
assert.ok(robots.text.includes("Disallow: /enquire"));
assert.ok(robots.text.includes("Disallow: /plan"));
assert.ok(robots.text.split("\n").length >= 7, "robots directives are newline separated");
const sitemap = await get("/sitemap.xml");
assert.equal(sitemap.response.status, 200);
assert.equal((sitemap.text.match(/<url>/g) || []).length, 8);
assert.ok(sitemap.text.includes("/experiences"), "public experiences catalogue is included in the sitemap");

console.log("PASS: health, storage bindings, six property records, homepage, six detail routes, private Field Office gate, public experiences catalogue, unauthenticated API protection, enquiry validation, platform database, host auth, guest and trip shells, PWA manifest/service worker, robots and sitemap.");
