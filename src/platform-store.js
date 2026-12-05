import { DurableObject } from "cloudflare:workers";

const json = (value, status = 200) => new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" } });
const clean = (value, max = 240) => String(value ?? "").trim().slice(0, max);
const isoNow = () => new Date().toISOString();
const validDate = value => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value + "T12:00:00Z"));
const token = (bytes = 24) => Array.from(crypto.getRandomValues(new Uint8Array(bytes)), b => b.toString(16).padStart(2, "0")).join("");
const readJson = async request => { try { const text = await request.text(); if (text.length > 24000) return { error: "Request is too large." }; return JSON.parse(text); } catch { return { error: "Invalid JSON request." }; } };

export class HeritagePlatformStore extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS platform_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS rate_limits (bucket_key TEXT PRIMARY KEY, count INTEGER NOT NULL, expires_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS properties (
        id TEXT PRIMARY KEY, slug TEXT NOT NULL UNIQUE, name TEXT NOT NULL, source_url TEXT,
        publication_status TEXT NOT NULL DEFAULT 'review_required', capacity INTEGER,
        nightly_rate_minor INTEGER, currency TEXT, booking_provider TEXT, booking_provider_ref TEXT,
        operational_notes TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS experiences (
        id TEXT PRIMARY KEY, slug TEXT NOT NULL UNIQUE, name TEXT NOT NULL, category TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '', location TEXT NOT NULL DEFAULT '', partner_name TEXT NOT NULL DEFAULT '',
        partner_contact TEXT, source_url TEXT, permission_status TEXT NOT NULL DEFAULT 'not_requested', permission_evidence TEXT, permission_approved_at TEXT,
        publication_status TEXT NOT NULL DEFAULT 'draft', booking_mode TEXT NOT NULL DEFAULT 'enquiry',
        price_minor INTEGER, currency TEXT, duration_minutes INTEGER, operational_notes TEXT,
        created_at TEXT NOT NULL, updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS itineraries (
        id TEXT PRIMARY KEY, share_token TEXT NOT NULL UNIQUE, title TEXT NOT NULL, arrival TEXT,
        departure TEXT, guests INTEGER NOT NULL DEFAULT 1, status TEXT NOT NULL DEFAULT 'draft',
        guest_name TEXT, guest_email TEXT, notes TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS itinerary_items (
        id TEXT PRIMARY KEY, itinerary_id TEXT NOT NULL REFERENCES itineraries(id) ON DELETE CASCADE,
        item_type TEXT NOT NULL, item_ref TEXT NOT NULL, day_number INTEGER NOT NULL DEFAULT 1,
        sort_order INTEGER NOT NULL DEFAULT 0, notes TEXT NOT NULL DEFAULT ''
      );
      CREATE TABLE IF NOT EXISTS enquiries (
        id TEXT PRIMARY KEY, reference TEXT NOT NULL UNIQUE, itinerary_id TEXT REFERENCES itineraries(id),
        property_id TEXT REFERENCES properties(id), experience_id TEXT, guest_name TEXT NOT NULL, guest_email TEXT NOT NULL,
        guest_phone TEXT NOT NULL, arrival TEXT NOT NULL, departure TEXT NOT NULL, guests INTEGER NOT NULL,
        pets TEXT NOT NULL DEFAULT 'No', message TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'new',
        source TEXT NOT NULL DEFAULT 'guest_platform', assigned_to TEXT, quote_amount_minor INTEGER,
        quote_currency TEXT, quote_expires_at TEXT, host_confirmed_at TEXT, booking_provider_ref TEXT,
        created_at TEXT NOT NULL, updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS guest_journeys (
        id TEXT PRIMARY KEY, access_token TEXT NOT NULL UNIQUE, enquiry_id TEXT REFERENCES enquiries(id),
        property_id TEXT REFERENCES properties(id), guest_name TEXT NOT NULL, arrival TEXT, departure TEXT,
        status TEXT NOT NULL DEFAULT 'pre_arrival', check_in_instructions TEXT NOT NULL DEFAULT '',
        house_manual_json TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL, updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS guest_requests (
        id TEXT PRIMARY KEY, journey_id TEXT NOT NULL REFERENCES guest_journeys(id), request_type TEXT NOT NULL,
        message TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'new', priority TEXT NOT NULL DEFAULT 'normal',
        created_at TEXT NOT NULL, updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS operations_tasks (
        id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
        category TEXT NOT NULL DEFAULT 'general', property_id TEXT REFERENCES properties(id),
        journey_id TEXT REFERENCES guest_journeys(id), assigned_to TEXT, status TEXT NOT NULL DEFAULT 'open',
        priority TEXT NOT NULL DEFAULT 'normal', due_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS audit_events (
        id TEXT PRIMARY KEY, actor TEXT NOT NULL, action TEXT NOT NULL, entity_type TEXT NOT NULL,
        entity_id TEXT NOT NULL, metadata_json TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_enquiries_status_created ON enquiries(status, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_tasks_status_due ON operations_tasks(status, due_at);
      CREATE INDEX IF NOT EXISTS idx_guest_requests_status ON guest_requests(status, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_itinerary_items_itinerary ON itinerary_items(itinerary_id, day_number, sort_order);
      CREATE INDEX IF NOT EXISTS idx_journeys_property ON guest_journeys(property_id, arrival);
    `);
    try { this.sql.exec("ALTER TABLE enquiries ADD COLUMN experience_id TEXT"); } catch {}
    try { this.sql.exec("ALTER TABLE experiences ADD COLUMN permission_evidence TEXT"); } catch {}
    try { this.sql.exec("ALTER TABLE experiences ADD COLUMN permission_approved_at TEXT"); } catch {}
    this.sql.exec("INSERT OR IGNORE INTO platform_meta(key,value) VALUES('schema_version','1')");
  }

  audit(actor, action, entityType, entityId, metadata = {}) {
    this.sql.exec("INSERT INTO audit_events(id,actor,action,entity_type,entity_id,metadata_json,created_at) VALUES(?,?,?,?,?,?,?)", token(12), actor, action, entityType, entityId, JSON.stringify(metadata), isoNow());
  }
  properties() { return this.sql.exec("SELECT * FROM properties ORDER BY name").toArray(); }
  overview() {
    const count = table => this.sql.exec("SELECT COUNT(*) AS count FROM " + table).one().count;
    const countWhere = (table, column, value) => this.sql.exec("SELECT COUNT(*) AS count FROM " + table + " WHERE " + column + " = ?", value).one().count;
    return {
      metrics: {
        properties: count("properties"), liveExperiences: countWhere("experiences", "publication_status", "published"),
        pendingExperienceApprovals: countWhere("experiences", "permission_status", "pending"),
        newEnquiries: countWhere("enquiries", "status", "new"),
        activeGuestJourneys: this.sql.exec("SELECT COUNT(*) AS count FROM guest_journeys WHERE status NOT IN ('completed','cancelled')").one().count,
        openTasks: this.sql.exec("SELECT COUNT(*) AS count FROM operations_tasks WHERE status NOT IN ('done','cancelled')").one().count,
        openGuestRequests: countWhere("guest_requests", "status", "new")
      },
      recentEnquiries: this.sql.exec("SELECT reference,guest_name,guest_email,guest_phone,arrival,departure,guests,status,created_at FROM enquiries ORDER BY created_at DESC LIMIT 8").toArray(),
      dueTasks: this.sql.exec("SELECT id,title,category,status,priority,due_at,assigned_to FROM operations_tasks WHERE status NOT IN ('done','cancelled') ORDER BY CASE priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 ELSE 2 END, due_at LIMIT 8").toArray(),
      recentGuestRequests: this.sql.exec("SELECT r.id,r.request_type,r.message,r.status,r.priority,r.created_at,j.guest_name,j.access_token,p.name AS property_name FROM guest_requests r JOIN guest_journeys j ON j.id=r.journey_id LEFT JOIN properties p ON p.id=j.property_id ORDER BY r.created_at DESC LIMIT 8").toArray()
    };
  }

  async fetch(request) {
    const url = new URL(request.url), path = url.pathname.replace(/\/+$/, "") || "/", method = request.method.toUpperCase();
    if (path === "/health" && method === "GET") return json({ ok: true, schemaVersion: 1, storage: "sqlite-durable-object" });
    if (path === "/rate-limit" && method === "POST") {
      const body = await readJson(request); if (body.error) return json(body, 400);
      const key = clean(body.key, 160), limit = Number(body.limit), windowSeconds = Number(body.windowSeconds);
      if (!key || !Number.isInteger(limit) || limit < 1 || limit > 100 || !Number.isInteger(windowSeconds) || windowSeconds < 30 || windowSeconds > 3600) return json({ error: "Invalid rate limit request." }, 422);
      const now = Math.floor(Date.now() / 1000), bucket = Math.floor(now / windowSeconds), bucketKey = key + ":" + bucket;
      const row = this.sql.exec("SELECT count FROM rate_limits WHERE bucket_key=?", bucketKey).toArray()[0];
      if (row && row.count >= limit) return json({ allowed: false, remaining: 0, resetAt: (bucket + 1) * windowSeconds });
      const count = (row?.count || 0) + 1;
      this.sql.exec("INSERT INTO rate_limits(bucket_key,count,expires_at) VALUES(?,?,?) ON CONFLICT(bucket_key) DO UPDATE SET count=excluded.count,expires_at=excluded.expires_at", bucketKey, count, (bucket + 2) * windowSeconds);
      this.sql.exec("DELETE FROM rate_limits WHERE expires_at < ?", now);
      return json({ allowed: true, remaining: Math.max(0, limit - count), resetAt: (bucket + 1) * windowSeconds });
    }

    if (path === "/bootstrap" && method === "POST") {
      const body = await readJson(request); if (body.error) return json(body, 400);
      const already = this.sql.exec("SELECT value FROM platform_meta WHERE key='catalog_bootstrapped'").toArray()[0];
      if (already) return json({ ok: true, alreadyBootstrapped: true, properties: this.properties() });
      const now = isoNow();
      for (const item of (Array.isArray(body.properties) ? body.properties : [])) {
        const slug = clean(item.slug, 80), name = clean(item.name, 120); if (!slug || !name) continue;
        this.sql.exec("INSERT OR IGNORE INTO properties(id,slug,name,source_url,publication_status,created_at,updated_at) VALUES(?,?,?,?,?,?,?)", slug, slug, name, clean(item.sourceUrl, 500), "review_required", now, now);
      }
      for (const item of (Array.isArray(body.experiences) ? body.experiences : [])) {
        const slug = clean(item.slug, 100), name = clean(item.name, 140); if (!slug || !name) continue;
        this.sql.exec("INSERT OR IGNORE INTO experiences(id,slug,name,category,description,location,partner_name,source_url,permission_status,publication_status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
          slug, slug, name, clean(item.category || "local", 60), clean(item.description, 1000), clean(item.location || "Rosendal, Free State", 160), clean(item.partnerName, 140), clean(item.sourceUrl, 500), "not_requested", "draft", now, now);
      }
      this.sql.exec("INSERT OR REPLACE INTO platform_meta(key,value) VALUES('catalog_bootstrapped','1')");
      this.audit("system", "bootstrap_catalog", "platform", "catalog", { properties: body.properties?.length || 0, experiences: body.experiences?.length || 0 });
      return json({ ok: true, properties: this.properties(), experiences: this.sql.exec("SELECT * FROM experiences ORDER BY name").toArray() });
    }

    if (path === "/public/experiences" && method === "GET") {
      return json({ experiences: this.sql.exec("SELECT slug,name,category,description,location,booking_mode,price_minor,currency,duration_minutes FROM experiences WHERE publication_status='published' AND permission_status='approved' AND permission_evidence IS NOT NULL AND TRIM(permission_evidence)<>'' ORDER BY name").toArray() });
    }
    if (path === "/overview" && method === "GET") return json(this.overview());
    if (path === "/properties" && method === "GET") return json({ properties: this.properties() });
    if (path === "/experiences" && method === "GET") return json({ experiences: this.sql.exec("SELECT * FROM experiences ORDER BY name").toArray() });
    if (path === "/operations" && method === "GET") {
      const q = clean(url.searchParams.get("q"), 120).toLowerCase(), status = clean(url.searchParams.get("status"), 40);
      const enquiries = this.sql.exec("SELECT e.*,p.name AS property_name,x.name AS experience_name FROM enquiries e LEFT JOIN properties p ON p.id=e.property_id LEFT JOIN experiences x ON x.id=e.experience_id ORDER BY e.created_at DESC LIMIT 200").toArray()
        .filter(row => (!status || row.status === status) && (!q || [row.reference,row.guest_name,row.guest_email,row.property_name].some(v => String(v || "").toLowerCase().includes(q))));
      const tasks = this.sql.exec("SELECT t.*,p.name AS property_name FROM operations_tasks t LEFT JOIN properties p ON p.id=t.property_id ORDER BY CASE t.status WHEN 'open' THEN 0 WHEN 'in_progress' THEN 1 ELSE 2 END, t.due_at LIMIT 200").toArray();
      const guestRequests = this.sql.exec("SELECT r.*,j.guest_name,j.access_token,p.name AS property_name FROM guest_requests r JOIN guest_journeys j ON j.id=r.journey_id LEFT JOIN properties p ON p.id=j.property_id ORDER BY r.created_at DESC LIMIT 200").toArray();
      const guestJourneys = this.sql.exec("SELECT j.id,j.access_token,j.guest_name,j.arrival,j.departure,j.status,j.created_at,p.name AS property_name FROM guest_journeys j LEFT JOIN properties p ON p.id=j.property_id ORDER BY j.created_at DESC LIMIT 200").toArray();
      return json({ enquiries, tasks, guestRequests, guestJourneys, properties: this.properties(), experiences: this.sql.exec("SELECT * FROM experiences ORDER BY name").toArray() });
    }

    if (path === "/itineraries" && method === "POST") {
      const body = await readJson(request); if (body.error) return json(body, 400);
      const title = clean(body.title || "A Rosendal stay", 120), arrival = clean(body.arrival, 10), departure = clean(body.departure, 10), guests = Number(body.guests || 1);
      if ((arrival && !validDate(arrival)) || (departure && !validDate(departure)) || (arrival && departure && departure <= arrival) || !Number.isInteger(guests) || guests < 1 || guests > 20) return json({ error: "Check your dates and guest count." }, 422);
      const id = token(16), shareToken = token(24), now = isoNow();
      this.sql.exec("INSERT INTO itineraries(id,share_token,title,arrival,departure,guests,status,guest_name,guest_email,notes,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
        id, shareToken, title, arrival || null, departure || null, guests, "draft", clean(body.guestName, 120) || null, clean(body.guestEmail, 180) || null, clean(body.notes, 1600), now, now);
      const items = Array.isArray(body.items) ? body.items.slice(0, 24) : [];
      for (let i = 0; i < items.length; i++) { const item = items[i] || {}, type = item.type === "experience" ? "experience" : "property", ref = clean(item.ref, 100); if (!ref) continue;
        this.sql.exec("INSERT INTO itinerary_items(id,itinerary_id,item_type,item_ref,day_number,sort_order,notes) VALUES(?,?,?,?,?,?,?)", token(12), id, type, ref, Math.max(1, Math.min(30, Number(item.day) || 1)), i, clean(item.notes, 400)); }
      this.audit("guest", "create_itinerary", "itinerary", id, { items: items.length });
      return json({ ok: true, itinerary: this.getItinerary(shareToken), shareUrl: "/trip/" + shareToken }, 201);
    }
    if (path.startsWith("/itineraries/") && method === "GET") {
      const itinerary = this.getItinerary(clean(path.slice("/itineraries/".length), 80));
      return itinerary ? json({ itinerary }) : json({ error: "Trip not found." }, 404);
    }

    if (path === "/enquiries" && method === "POST") {
      const body = await readJson(request); if (body.error) return json(body, 400);
      const name = clean(body.name, 100), email = clean(body.email, 180).toLowerCase(), phone = clean(body.phone, 40);
      const property = clean(body.property, 100), arrival = clean(body.arrival, 10), departure = clean(body.departure, 10);
      const guests = Number(body.guests), pets = clean(body.pets || "No", 20), message = clean(body.message, 1800);
      const experienceRef = clean(body.experienceRef, 100);
      const propertyRow = property ? this.sql.exec("SELECT id FROM properties WHERE id=? OR name=? OR slug=? LIMIT 1", property, property, property).toArray()[0] : null;
      const experienceRow = experienceRef ? this.sql.exec("SELECT id FROM experiences WHERE slug=? AND publication_status='published' AND permission_status='approved' LIMIT 1", experienceRef).toArray()[0] : null;
      if (experienceRef && !experienceRow) return json({ error: "That experience is not currently available to enquire about." }, 422);
      if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || phone.replace(/\D/g, "").length < 7 || !validDate(arrival) || !validDate(departure) || departure <= arrival || !Number.isInteger(guests) || guests < 1 || guests > 20 || !["No","Yes","Ask me"].includes(pets)) return json({ error: "Please check your contact details, dates and party size." }, 422);
      if (arrival < new Date().toISOString().slice(0, 10)) return json({ error: "Arrival must be today or a future date." }, 422);
      const id = token(16), reference = token(5).toUpperCase(), now = isoNow(), itineraryToken = clean(body.itineraryId, 80);
      const itinerary = itineraryToken ? this.sql.exec("SELECT id FROM itineraries WHERE id=? OR share_token=? LIMIT 1", itineraryToken, itineraryToken).toArray()[0] : null;
      this.sql.exec("INSERT INTO enquiries(id,reference,itinerary_id,property_id,experience_id,guest_name,guest_email,guest_phone,arrival,departure,guests,pets,message,status,source,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        id, reference, itinerary?.id || null, propertyRow?.id || null, experienceRow?.id || null, name, email, phone, arrival, departure, guests, pets, message, "new", clean(body.source || "guest_platform", 80), now, now);
      this.audit("guest", "create_enquiry", "enquiry", reference, { property: property || null, experience: experienceRef || null });
      return json({ ok: true, reference, message: "Request received. This is not a confirmed booking." }, 201);
    }
    if (path.startsWith("/enquiries/") && method === "PATCH") {
      const reference = clean(path.slice("/enquiries/".length), 80), body = await readJson(request); if (body.error) return json(body, 400);
      const allowed = ["new","contacted","quoted","awaiting_guest","host_confirmed","booking_confirmed","closed"];
      if (!allowed.includes(body.status)) return json({ error: "Invalid enquiry status." }, 422);
      const row = this.sql.exec("SELECT * FROM enquiries WHERE reference=?", reference).toArray()[0]; if (!row) return json({ error: "Enquiry not found." }, 404);
      const quote = body.quoteAmountMinor === undefined ? row.quote_amount_minor : (body.quoteAmountMinor === null || body.quoteAmountMinor === "" ? null : Number(body.quoteAmountMinor));
      if (quote !== null && (!Number.isSafeInteger(quote) || quote < 0)) return json({ error: "Invalid quote amount." }, 422);
      this.sql.exec("UPDATE enquiries SET status=?,quote_amount_minor=?,quote_currency=?,quote_expires_at=?,assigned_to=?,updated_at=? WHERE reference=?",
        body.status, quote, clean(body.quoteCurrency || row.quote_currency || "", 3) || null, clean(body.quoteExpiresAt || row.quote_expires_at || "", 30) || null,
        clean(body.assignedTo || row.assigned_to || "", 120) || null, isoNow(), reference);
      this.audit("host", "update_enquiry", "enquiry", reference, { status: body.status });
      return json({ ok: true, enquiry: this.sql.exec("SELECT * FROM enquiries WHERE reference=?", reference).one() });
    }

    if (path === "/tasks" && method === "POST") {
      const body = await readJson(request); if (body.error) return json(body, 400);
      const title = clean(body.title, 180); if (title.length < 3) return json({ error: "Add a task title." }, 422);
      const category = clean(body.category || "general", 40), priority = ["low","normal","high","urgent"].includes(body.priority) ? body.priority : "normal", dueAt = clean(body.dueAt, 40);
      const id = token(16), now = isoNow();
      this.sql.exec("INSERT INTO operations_tasks(id,title,description,category,property_id,assigned_to,status,priority,due_at,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
        id, title, clean(body.description, 1200), category, clean(body.propertyId, 100) || null, clean(body.assignedTo, 120) || null, "open", priority, dueAt || null, now, now);
      this.audit("host", "create_task", "task", id, { category, priority });
      return json({ ok: true, task: this.sql.exec("SELECT * FROM operations_tasks WHERE id=?", id).one() }, 201);
    }
    if (path.startsWith("/tasks/") && method === "PATCH") {
      const id = clean(path.slice("/tasks/".length), 80), body = await readJson(request); if (body.error) return json(body, 400);
      const row = this.sql.exec("SELECT * FROM operations_tasks WHERE id=?", id).toArray()[0]; if (!row) return json({ error: "Task not found." }, 404);
      const status = ["open","in_progress","blocked","done","cancelled"].includes(body.status) ? body.status : row.status, assigned = body.assignedTo === undefined ? row.assigned_to : clean(body.assignedTo, 120);
      this.sql.exec("UPDATE operations_tasks SET status=?,assigned_to=?,updated_at=? WHERE id=?", status, assigned || null, isoNow(), id);
      this.audit("host", "update_task", "task", id, { status });
      return json({ ok: true, task: this.sql.exec("SELECT * FROM operations_tasks WHERE id=?", id).one() });
    }

    if (path === "/guest-journeys" && method === "POST") {
      const body = await readJson(request); if (body.error) return json(body, 400);
      const guestName = clean(body.guestName, 120), propertyId = clean(body.propertyId, 100);
      if (guestName.length < 2) return json({ error: "Guest name is required." }, 422);
      const property = this.sql.exec("SELECT id FROM properties WHERE id=? OR slug=? LIMIT 1", propertyId, propertyId).toArray()[0];
      if (!property) return json({ error: "Choose a property in the platform." }, 422);
      const id = token(16), accessToken = token(24), now = isoNow();
      this.sql.exec("INSERT INTO guest_journeys(id,access_token,property_id,guest_name,arrival,departure,status,check_in_instructions,house_manual_json,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
        id, accessToken, property.id, guestName, clean(body.arrival, 10) || null, clean(body.departure, 10) || null, "pre_arrival", clean(body.checkInInstructions, 2000), JSON.stringify(body.houseManual || {}), now, now);
      this.audit("host", "create_guest_journey", "guest_journey", id, { propertyId });
      return json({ ok: true, journey: { id, accessToken, guestName, propertyId, arrival: body.arrival || null, departure: body.departure || null, status: "pre_arrival" }, guestUrl: "/journey/" + accessToken }, 201);
    }
    if (path.startsWith("/guest-journeys/") && method === "PATCH") {
      const id = clean(path.slice("/guest-journeys/".length), 80), body = await readJson(request);
      if (body.error) return json(body, 400);
      const row = this.sql.exec("SELECT * FROM guest_journeys WHERE id=?", id).toArray()[0];
      if (!row) return json({ error: "Guest journey not found." }, 404);
      const status = ["pre_arrival","in_stay","completed","cancelled"].includes(body.status) ? body.status : row.status;
      const instructions = body.checkInInstructions === undefined ? row.check_in_instructions : clean(body.checkInInstructions, 2000);
      const manual = body.houseManual === undefined ? row.house_manual_json : JSON.stringify(body.houseManual || {});
      this.sql.exec("UPDATE guest_journeys SET status=?,check_in_instructions=?,house_manual_json=?,updated_at=? WHERE id=?",
        status, instructions, manual, isoNow(), id);
      this.audit("host", "update_guest_journey", "guest_journey", id, { status });
      return json({ ok: true, journey: this.sql.exec("SELECT * FROM guest_journeys WHERE id=?", id).one() });
    }

    if (path.startsWith("/guest-journeys/") && path.endsWith("/requests") && method === "POST") {
      const accessToken = clean(path.split("/")[2], 80), body = await readJson(request); if (body.error) return json(body, 400);
      const journey = this.sql.exec("SELECT id,status FROM guest_journeys WHERE access_token=?", accessToken).toArray()[0]; if (!journey) return json({ error: "Guest journey not found." }, 404);
      if (["completed","cancelled"].includes(journey.status)) return json({ error: "This guest journey is closed; contact the host team directly." }, 410);
      const type = ["arrival","housekeeping","maintenance","question","other"].includes(body.type) ? body.type : "other", message = clean(body.message, 1200);
      if (message.length < 3) return json({ error: "Please add a little more detail." }, 422);
      const id = token(16), now = isoNow();
      this.sql.exec("INSERT INTO guest_requests(id,journey_id,request_type,message,status,priority,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)", id, journey.id, type, message, "new", "normal", now, now);
      this.audit("guest", "create_guest_request", "guest_request", id, { type });
      return json({ ok: true, requestId: id, message: "Your request has been sent to the host team." }, 201);
    }
    if (path.startsWith("/guest-journeys/") && method === "GET") {
      const accessToken = clean(path.slice("/guest-journeys/".length), 80), row = this.sql.exec("SELECT j.*,p.name AS property_name FROM guest_journeys j LEFT JOIN properties p ON p.id=j.property_id WHERE j.access_token=?", accessToken).toArray()[0];
      if (!row) return json({ error: "Guest journey not found." }, 404);
      if (["completed","cancelled"].includes(row.status)) return json({ error: "This guest journey has been closed and its access link is no longer active." }, 410);
      return json({ journey: row, requests: this.sql.exec("SELECT id,request_type,message,status,priority,created_at FROM guest_requests WHERE journey_id=? ORDER BY created_at DESC", row.id).toArray() });
    }
    if (path.startsWith("/guest-requests/") && method === "PATCH") {
      const id = clean(path.slice("/guest-requests/".length), 80), body = await readJson(request); if (body.error) return json(body, 400);
      const status = ["new","acknowledged","in_progress","resolved","closed"].includes(body.status) ? body.status : null;
      if (!status) return json({ error: "Invalid request status." }, 422);
      const row = this.sql.exec("SELECT id FROM guest_requests WHERE id=?", id).toArray()[0]; if (!row) return json({ error: "Guest request not found." }, 404);
      this.sql.exec("UPDATE guest_requests SET status=?,updated_at=? WHERE id=?", status, isoNow(), id);
      this.audit("host", "update_guest_request", "guest_request", id, { status });
      return json({ ok: true, request: this.sql.exec("SELECT * FROM guest_requests WHERE id=?", id).one() });
    }

    if (path.startsWith("/properties/") && method === "PATCH") {
      const id = clean(path.slice("/properties/".length), 100), body = await readJson(request);
      if (body.error) return json(body, 400);
      const row = this.sql.exec("SELECT * FROM properties WHERE id=? OR slug=? LIMIT 1", id, id).toArray()[0];
      if (!row) return json({ error: "Property not found." }, 404);
      const capacity = body.capacity === undefined ? row.capacity : (body.capacity === null || body.capacity === "" ? null : Number(body.capacity));
      const rate = body.nightlyRateMinor === undefined ? row.nightly_rate_minor : (body.nightlyRateMinor === null || body.nightlyRateMinor === "" ? null : Number(body.nightlyRateMinor));
      if (capacity !== null && (!Number.isInteger(capacity) || capacity < 1 || capacity > 30)) return json({ error: "Capacity must be between 1 and 30." }, 422);
      if (rate !== null && (!Number.isSafeInteger(rate) || rate < 0)) return json({ error: "Invalid nightly rate." }, 422);
      const publication = ["review_required","draft","published","archived"].includes(body.publicationStatus) ? body.publicationStatus : row.publication_status;
      if (publication === "published" && (!capacity || rate === null)) return json({ error: "Verify capacity and nightly rate before publishing this property." }, 422);
      this.sql.exec("UPDATE properties SET capacity=?,nightly_rate_minor=?,currency=?,publication_status=?,operational_notes=?,updated_at=? WHERE id=?",
        capacity, rate, rate === null ? row.currency : "ZAR", publication, body.operationalNotes === undefined ? row.operational_notes : clean(body.operationalNotes, 1200), isoNow(), row.id);
      this.audit("host", "update_property_record", "property", row.id, { publication, capacityVerified: capacity !== null, rateVerified: rate !== null });
      return json({ ok: true, property: this.sql.exec("SELECT * FROM properties WHERE id=?", row.id).one() });
    }

    if (path === "/experiences" && method === "POST") {
      const body = await readJson(request); if (body.error) return json(body, 400);
      const name = clean(body.name, 140), partner = clean(body.partnerName, 140);
      if (name.length < 3 || partner.length < 2) return json({ error: "Experience and partner names are required." }, 422);
      const slug = clean(body.slug || name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""), 100), now = isoNow(), id = token(16);
      try {
        this.sql.exec("INSERT INTO experiences(id,slug,name,category,description,location,partner_name,partner_contact,source_url,permission_status,publication_status,booking_mode,price_minor,currency,duration_minutes,operational_notes,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
          id, slug, name, clean(body.category || "local", 60), clean(body.description, 1200), clean(body.location || "Rosendal, Free State", 160), partner, clean(body.partnerContact, 180) || null,
          clean(body.sourceUrl, 500) || null, "pending", "draft", clean(body.bookingMode || "enquiry", 30), body.priceMinor == null ? null : Number(body.priceMinor), clean(body.currency || "ZAR", 3),
          Number.isInteger(Number(body.durationMinutes)) ? Number(body.durationMinutes) : null, clean(body.operationalNotes, 1200), now, now);
      } catch { return json({ error: "An experience with that name or slug already exists." }, 409); }
      this.audit("host", "create_experience_draft", "experience", id, { partner, permissionStatus: "pending" });
      return json({ ok: true, experience: this.sql.exec("SELECT * FROM experiences WHERE id=?", id).one(), notice: "Draft only. Partner permission and content approval are required before publication." }, 201);
    }
    if (path.startsWith("/experiences/") && method === "PATCH") {
      const id = clean(path.slice("/experiences/".length), 80), body = await readJson(request); if (body.error) return json(body, 400);
      const row = this.sql.exec("SELECT * FROM experiences WHERE id=? OR slug=? LIMIT 1", id, id).toArray()[0]; if (!row) return json({ error: "Experience not found." }, 404);
      const permission = ["not_requested","pending","approved","rejected"].includes(body.permissionStatus) ? body.permissionStatus : row.permission_status;
      const evidence = body.permissionEvidence === undefined ? row.permission_evidence : clean(body.permissionEvidence, 500);
      if (permission === "approved" && !evidence) return json({ error: "Record the partner's approval evidence before approving this listing." }, 422);
      let publication = ["draft","published","archived"].includes(body.publicationStatus) ? body.publicationStatus : row.publication_status;
      if (publication === "published" && (permission !== "approved" || !evidence)) return json({ error: "A listing needs documented partner approval before publication." }, 422);
      if (permission !== "approved" && publication === "published") publication = "draft";
      const approvedAt = permission === "approved" ? (row.permission_approved_at || isoNow()) : null;
      this.sql.exec("UPDATE experiences SET permission_status=?,permission_evidence=?,permission_approved_at=?,publication_status=?,updated_at=? WHERE id=?",
        permission, evidence || null, approvedAt, publication, isoNow(), row.id);
      this.audit("host", "update_experience_approval", "experience", row.id, { permission, publication, evidenceRecorded: !!evidence });
      return json({ ok: true, experience: this.sql.exec("SELECT * FROM experiences WHERE id=?", row.id).one() });
    }
    if (path === "/audit" && method === "GET") return json({ events: this.sql.exec("SELECT * FROM audit_events ORDER BY created_at DESC LIMIT 100").toArray() });
    return json({ error: "Platform resource not found." }, 404);
  }

  getItinerary(shareToken) {
    const itinerary = this.sql.exec("SELECT * FROM itineraries WHERE share_token=?", shareToken).toArray()[0];
    if (!itinerary) return null;
    return { ...itinerary, items: this.sql.exec("SELECT * FROM itinerary_items WHERE itinerary_id=? ORDER BY day_number,sort_order", itinerary.id).toArray() };
  }
}
