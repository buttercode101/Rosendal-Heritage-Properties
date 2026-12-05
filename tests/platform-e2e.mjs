import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { chromium } from "playwright";

const port = 8788;
const base = "http://127.0.0.1:" + port;
const adminToken = "local-only-platform-test-token";
const child = spawn(resolve("node_modules/.bin/wrangler"), [
  "dev", "--local", "--ip", "127.0.0.1", "--port", String(port),
  "--var", "ADMIN_TOKEN:" + adminToken
], { stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, WRANGLER_SEND_METRICS: "false" } });
let logs = "", spawnError = null, exited = false;
child.stdout.on("data", chunk => logs += chunk.toString());
child.stderr.on("data", chunk => logs += chunk.toString());
child.on("error", error => { spawnError = error; });
child.on("exit", () => { exited = true; });
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const datePlus = days => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
async function request(path, options = {}) {
  const headers = new Headers(options.headers || {});
  if (options.body !== undefined && !headers.has("content-type")) headers.set("content-type", "application/json");
  const response = await fetch(base + path, {
    method: options.method || "GET", headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    signal: AbortSignal.timeout(5000)
  });
  const text = await response.text();
  let data = null;
  try { data = JSON.parse(text); } catch {}
  return { status: response.status, data, text, headers: response.headers };
}
async function waitForServer() {
  const until = Date.now() + 30000;
  while (Date.now() < until) {
    if (spawnError) throw spawnError;
    if (exited) throw new Error("Wrangler exited before becoming ready.\n" + logs.slice(-5000));
    try {
      const result = await request("/api/health");
      if (result.status === 200 && result.data?.platform?.storage === "sqlite-durable-object") return;
    } catch {}
    await pause(500);
  }
  throw new Error("Local Worker did not become ready within 30 seconds.\n" + logs.slice(-5000));
}
async function stopWorker() {
  if (exited) return;
  child.kill("SIGTERM");
  await Promise.race([new Promise(resolve => child.once("exit", resolve)), pause(5000)]);
  if (!exited) child.kill("SIGKILL");
}
try {
  console.log("Starting isolated local Worker with SQLite Durable Object storage…");
  await waitForServer();
  console.log("Local Worker and SQLite storage are ready.");

  const health = await request("/api/health");
  assert.equal(health.status, 200);
  assert.equal(health.data.platform.storage, "sqlite-durable-object");

  const denied = await request("/api/platform/overview");
  assert.equal(denied.status, 401, "operating data is private");
  const login = await request("/api/admin/session", { method: "POST", headers: { authorization: "Bearer " + adminToken } });
  assert.equal(login.status, 200, "host access code accepted");
  const auth = { authorization: "Bearer " + adminToken };

  const overview = await request("/api/platform/overview", { headers: auth });
  assert.equal(overview.status, 200);
  assert.equal(overview.data.metrics.properties, 6, "first-use bootstrap creates the six property records");
  assert.equal(overview.data.metrics.newEnquiries, 0);
  const properties = await request("/api/platform/operations", { headers: auth });
  assert.equal(properties.status, 200);
  assert.equal(properties.data.properties.length, 6);
  assert.ok(properties.data.properties.every(p => p.capacity === null && p.nightly_rate_minor === null), "unverified property data remains blank");
  console.log("PASS: host authentication, bootstrap and property governance.");

  const blockedPublish = await request("/api/platform/properties/the-bank", { method: "PATCH", headers: auth, body: { publicationStatus: "published" } });
  assert.equal(blockedPublish.status, 422, "property cannot publish without verified capacity and rate");
  const propertyUpdate = await request("/api/platform/properties/the-bank", { method: "PATCH", headers: auth, body: { capacity: 6, nightlyRateMinor: 150000, publicationStatus: "published" } });
  assert.equal(propertyUpdate.status, 200);
  assert.equal(propertyUpdate.data.property.publication_status, "published");

  const arrival = datePlus(14), departure = datePlus(17);
  const trip = await request("/api/platform/itineraries", {
    method: "POST",
    body: { title: "The Bank · Rosendal weekend", arrival, departure, guests: 2,
      items: [{ type: "property", ref: "The Bank", day: 1 }, { type: "experience", ref: "Wine bar", day: 2 }],
      notes: "A local-only test itinerary." }
  });
  assert.equal(trip.status, 201, "guest can save a persistent itinerary");
  const shareToken = trip.data.itinerary.share_token;
  assert.equal(shareToken.length, 48);
  const savedTrip = await request("/api/platform/itineraries/" + shareToken);
  assert.equal(savedTrip.status, 200);
  assert.equal(savedTrip.data.itinerary.items.length, 2);
  assert.equal((await request("/trip/" + shareToken)).status, 200, "shareable trip page is served");
  console.log("PASS: persistent trip planning and share link retrieval.");

  const enquiry = await request("/api/enquiries", {
    method: "POST",
    body: { name: "Local QA Guest", email: "local-qa@example.test", phone: "+27820000000",
      property: "The Bank", arrival, departure, guests: 2, pets: "No",
      message: "Local end-to-end test enquiry.", itineraryId: shareToken }
  });
  assert.equal(enquiry.status, 201, "public enquiry is persisted");
  const reference = enquiry.data.reference;
  assert.ok(reference);
  const quote = await request("/api/platform/enquiries/" + reference, {
    method: "PATCH", headers: auth, body: { status: "quoted", quoteAmountMinor: 250000, quoteCurrency: "ZAR" }
  });
  assert.equal(quote.status, 200);
  assert.equal(quote.data.enquiry.status, "quoted");
  assert.equal(quote.data.enquiry.quote_amount_minor, 250000);
  assert.ok(quote.data.enquiry.itinerary_id, "enquiry is linked to the saved trip");
  console.log("PASS: enquiry creation, itinerary attribution and quote progression.");

  const task = await request("/api/platform/tasks", {
    method: "POST", headers: auth,
    body: { title: "Prepare The Bank", category: "housekeeping", propertyId: "the-bank",
      priority: "high", assignedTo: "Local QA", dueAt: datePlus(12) + "T10:00:00.000Z", description: "Local test task." }
  });
  assert.equal(task.status, 201);
  const taskId = task.data.task.id;
  const taskUpdate = await request("/api/platform/tasks/" + taskId, { method: "PATCH", headers: auth, body: { status: "done" } });
  assert.equal(taskUpdate.status, 200);
  assert.equal(taskUpdate.data.task.status, "done");
  console.log("PASS: operations task creation, assignment and completion.");

  const journey = await request("/api/platform/guest-journeys", {
    method: "POST", headers: auth,
    body: { guestName: "Local QA Guest", propertyId: "the-bank", arrival, departure, checkInInstructions: "Use the host-approved arrival instructions." }
  });
  assert.equal(journey.status, 201);
  const guestToken = journey.data.journey.accessToken;
  assert.equal(guestToken.length, 48);
  assert.equal((await request("/journey/" + guestToken)).status, 200);
  const guestData = await request("/api/platform/guest-journeys/" + guestToken);
  assert.equal(guestData.status, 200);
  assert.equal(guestData.data.journey.guest_name, "Local QA Guest");
  const guestRequest = await request("/api/platform/guest-journeys/" + guestToken + "/requests", {
    method: "POST", body: { type: "arrival", message: "Please confirm the arrival window." }
  });
  assert.equal(guestRequest.status, 201);
  const requestUpdate = await request("/api/platform/guest-requests/" + guestRequest.data.requestId, {
    method: "PATCH", headers: auth, body: { status: "resolved" }
  });
  assert.equal(requestUpdate.status, 200);
  assert.equal(requestUpdate.data.request.status, "resolved");
  console.log("PASS: private guest journey, service request and host resolution.");

  const publicExperiencesBefore = await request("/api/platform/public/experiences");
  assert.equal(publicExperiencesBefore.status, 200);
  assert.equal(publicExperiencesBefore.data.experiences.length, 0, "unapproved partner records are not public");

  const experience = await request("/api/platform/experiences", {
    method: "POST", headers: auth,
    body: { name: "Local QA tasting", partnerName: "Independent QA Partner", category: "food",
      description: "Local test draft.", location: "Rosendal, Free State", bookingMode: "enquiry" }
  });
  assert.equal(experience.status, 201);
  const experienceId = experience.data.experience.id;
  assert.equal(experience.data.experience.permission_status, "pending");
  const deniedPublish = await request("/api/platform/experiences/" + experienceId, {
    method: "PATCH", headers: auth, body: { publicationStatus: "published" }
  });
  assert.equal(deniedPublish.status, 422, "partner experience cannot publish while permission is pending");
  const deniedApproval = await request("/api/platform/experiences/" + experienceId, {
    method: "PATCH", headers: auth, body: { permissionStatus: "approved", publicationStatus: "published" }
  });
  assert.equal(deniedApproval.status, 422, "approval cannot be recorded without evidence");
  const approved = await request("/api/platform/experiences/" + experienceId, {
    method: "PATCH", headers: auth, body: { permissionStatus: "approved", permissionEvidence: "Partner approval email confirmed 2026-12-05", publicationStatus: "published" }
  });
  assert.equal(approved.status, 200);
  assert.equal(approved.data.experience.publication_status, "published");
  const publicExperiences = await request("/api/platform/public/experiences");
  assert.ok(publicExperiences.data.experiences.some(x => x.slug === "local-qa-tasting"), "only approved experiences enter the public catalogue");
  assert.equal((await request("/experiences")).status, 200, "public experience catalogue page is served");

  const experienceEnquiry = await request("/api/enquiries", {
    method: "POST",
    body: { name: "Local QA Experience Guest", email: "experience-qa@example.test", phone: "+27820000001",
      property: "The Bank", arrival, departure, guests: 2, pets: "No",
      message: "Please tell me more about this approved experience.", experienceRef: "local-qa-tasting" }
  });
  assert.equal(experienceEnquiry.status, 201, "guest can enquire about an approved experience");
  const experienceEnquiryReference = experienceEnquiry.data.reference;

  const operations = await request("/api/platform/operations", { headers: auth });
  assert.equal(operations.status, 200);
  assert.ok(operations.data.enquiries.some(x => x.reference === reference));
  assert.ok(operations.data.enquiries.some(x => x.reference === experienceEnquiryReference && x.experience_name === "Local QA tasting"), "experience interest is attached to the commercial enquiry");
  assert.ok(operations.data.tasks.some(x => x.id === taskId && x.status === "done"));
  assert.ok(operations.data.guestRequests.some(x => x.id === guestRequest.data.requestId && x.status === "resolved"));
  assert.ok(operations.data.experiences.some(x => x.id === experienceId && x.publication_status === "published"));
  const audit = await request("/api/platform/audit", { headers: auth });
  assert.equal(audit.status, 200);
  assert.ok(audit.data.events.length >= 8, "material host and guest actions are audited");

  console.log("PASS: partner permission gate, publication control, operations aggregation and audit history.");

  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const pageErrors = [];
    page.on("pageerror", error => pageErrors.push(error.message));
    async function assertUniqueIds(label) {
      const duplicates = await page.evaluate(() => {
        const counts = new Map();
        document.querySelectorAll("[id]").forEach(el => counts.set(el.id, (counts.get(el.id) || 0) + 1));
        return [...counts.entries()].filter(([,count]) => count > 1).map(([id]) => id);
      });
      assert.deepEqual(duplicates, [], label + " has unique element IDs");
    }
    await page.goto(base + "/operations", { waitUntil: "domcontentloaded" });
    await page.locator("#accesscode").fill(adminToken);
    await page.locator("#loginbutton").click();
    await page.locator("#app:not(.hidden)").waitFor({ timeout: 10000 });
    await page.waitForFunction(() => document.querySelectorAll("#metrics .metric").length === 7, { timeout: 10000 });
    assert.equal(await page.locator("#metrics .metric").count(), 7, "overview renders platform metrics");

    await page.locator('[data-tab="enquiries"]').click();
    assert.equal(await page.locator("#enquiryrows tr").count(), 2, "both property and experience enquiries appear in the commercial pipeline");
    await page.locator("#enquirysearch").fill(reference);
    assert.equal(await page.locator("#enquiryrows tr").count(), 1, "reference search isolates the quoted enquiry");
    assert.equal(await page.locator("#enquiryrows select").inputValue(), "quoted");
    assert.equal(await page.locator("#enquiryrows input[type=number]").inputValue(), "2500.00");
    await page.locator("#enquirysearch").fill("not-a-real-reference");
    assert.equal(await page.locator("#enquiryrows tr").count(), 1, "empty-state row replaces filtered results");
    await page.locator("#enquirysearch").fill(reference);
    assert.equal(await page.locator("#enquiryrows tr").count(), 1);

    await page.locator('[data-tab="tasks"]').click();
    assert.equal(await page.locator("#taskcards .record").count(), 1);
    assert.equal(await page.locator("#taskcards .record select").inputValue(), "done");

    await page.locator('[data-tab="guestrequests"]').click();
    assert.equal(await page.locator("#requestcards .record").count(), 1);
    assert.equal(await page.locator("#requestcards .record select").inputValue(), "resolved");

    await page.locator('[data-tab="journeys"]').click();
    assert.equal(await page.locator("#journeycards .record").count(), 1, "existing guest journey is listed");
    await page.locator('#journeyform [name="guestName"]').fill("UI QA Guest");
    await page.locator('#journeyform [name="propertyId"]').selectOption("the-bank");
    await page.locator('#journeyform [name="arrival"]').fill(arrival);
    await page.locator('#journeyform [name="departure"]').fill(departure);
    await page.locator('#journeyform [name="checkInInstructions"]').fill("UI test arrival instructions.");
    await page.locator('#journeyform button[type="submit"]').click();
    await page.locator("#journeylink a").waitFor({ timeout: 10000 });
    const uiJourneyUrl = await page.locator("#journeylink a").getAttribute("href");
    assert.match(uiJourneyUrl, /^\/journey\/[a-f0-9]{48}$/);
    await page.waitForFunction(() => document.querySelectorAll("#journeycards .record").length === 2, null, { timeout: 10000 });
    assert.equal(await page.locator("#journeycards .record").count(), 2, "new guest journey appears in the register");
    const uiJourney = page.locator("#journeycards .record").filter({ hasText: "UI QA Guest" });
    await uiJourney.locator("select").selectOption("in_stay");
    await uiJourney.locator("button").click();
    await page.waitForFunction(() => { const card = [...document.querySelectorAll("#journeycards .record")].find(el => el.textContent.includes("UI QA Guest")); return card?.querySelector("select")?.value === "in_stay"; }, null, { timeout: 10000 });
    assert.equal(await page.locator("#journeycards .record").filter({ hasText: "UI QA Guest" }).locator("select").inputValue(), "in_stay", "host can advance a guest journey");
    const uiJourneyCard = page.locator("#journeycards .record").filter({ hasText: "UI QA Guest" });
    await uiJourneyCard.locator("select").selectOption("completed");
    await uiJourneyCard.locator("button").click();
    await page.waitForFunction(() => { const card = [...document.querySelectorAll("#journeycards .record")].find(el => el.textContent.includes("UI QA Guest")); return card?.querySelector("select")?.value === "completed"; }, null, { timeout: 10000 });
    assert.match(await page.locator("#journeylink").innerText(), /Guest access revoked/, "the last-issued link is clearly marked inactive");
    const uiJourneyToken = uiJourneyUrl.split("/").pop();
    assert.equal(await request("/api/platform/guest-journeys/" + uiJourneyToken).then(r => r.status), 410, "closed guest journey revokes portal access");
    assert.equal((await request("/api/platform/guest-journeys/" + uiJourneyToken + "/requests", { method: "POST", body: { type: "question", message: "A closed journey must not accept requests." } })).status, 410, "closed guest journey cannot receive new requests");
    assert.equal(await page.locator("#journeycards .record").filter({ hasText: "UI QA Guest" }).locator("a").count(), 0, "closed journey link is hidden from the host register");

    await page.locator('[data-tab="properties"]').click();
    assert.equal(await page.locator("#propertycards .record").count(), 6);
    assert.ok(await page.locator("#propertycards .record").filter({ hasText: "The Bank" }).locator(".tag.green").count());

    await page.goto(base + "/experiences", { waitUntil: "domcontentloaded" });
    await page.locator("#grid .card").waitFor({ timeout: 10000 });
    assert.equal(await page.locator("#grid .card").count(), 1, "approved partner experience is visible to guests");
    assert.match(await page.locator("#grid .card a").getAttribute("href"), /experience=local-qa-tasting/);
    await assertUniqueIds("public experiences catalogue");
    for (const width of [1120, 768, 390, 375, 320]) {
      await page.setViewportSize({ width, height: 900 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false, width + "px public experience catalogue has no horizontal overflow");
    }
    await page.setViewportSize({ width: 1440, height: 1000 });

    await page.goto(base + "/operations", { waitUntil: "domcontentloaded" });
    await page.locator("#app:not(.hidden)").waitFor({ timeout: 10000 });
    await page.waitForFunction(() => document.querySelectorAll("#metrics .metric").length === 7, { timeout: 10000 });
    await page.locator('[data-tab="experiences"]').click();
    assert.ok(await page.locator("#experiencecards .record").filter({ hasText: "Local QA tasting" }).count());
    assert.equal(await page.locator("#experiencecards .record").filter({ hasText: "Local QA tasting" }).locator("input.permission-evidence").inputValue(), "Partner approval email confirmed 2026-12-05", "partner approval evidence is retained in the host register");

    const latestAudit = await request("/api/platform/audit", { headers: auth });
    const expectedAuditRows = latestAudit.data.events.length;
    await page.locator('[data-tab="activity"]').click();
    await page.waitForFunction(count => document.querySelectorAll("#auditrows tr").length === count, expectedAuditRows, { timeout: 10000 });
    assert.equal(await page.locator("#auditrows tr").count(), expectedAuditRows, "activity history renders each audit event exactly once");

    for (const width of [1120, 768, 390, 375, 320]) {
      await page.setViewportSize({ width, height: 900 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false, width + "px authenticated Field Office has no horizontal overflow");
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.screenshot({ path: "artifacts/field-office-authenticated.png", fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: "artifacts/field-office-authenticated-mobile.png", fullPage: true });
    assert.deepEqual(pageErrors, [], "authenticated Field Office has no uncaught browser errors");

    await page.locator("#logout").click();
    assert.equal(await page.locator("#loginview").isVisible(), true, "sign out returns to the login gate");
    assert.equal(await page.locator("#app").isVisible(), false, "operational data is hidden after sign out");
  } finally {
    await browser.close();
  }
  console.log("PASS: authenticated Field Office UI — navigation, enquiries, tasks, guest requests, journey creation, property/experience registers, audit, responsive widths and sign-out.");
  console.log("PASS: local SQLite hospitality platform E2E — all core workflows.");
} catch (error) {
  console.error("PLATFORM E2E FAILED:", error.stack || error.message);
  console.error(logs.slice(-6000));
  process.exitCode = 1;
} finally {
  await stopWorker();
}
