import assert from "node:assert/strict";
import { chromium } from "playwright";

const base = process.env.PREVIEW_URL || "https://rosendal-heritage-properties.buttercoder-dev.workers.dev";
const browser = await chromium.launch({headless:true});
const errors = [];
try {
  const page = await browser.newPage({viewport:{width:1440,height:1000},deviceScaleFactor:1});
  page.on("pageerror", e => { errors.push(e.message); console.log("PAGEERROR:",e.stack||e.message); });
  async function assertUniqueIds(label) {
    const duplicates = await page.evaluate(() => {
      const counts = new Map();
      document.querySelectorAll("[id]").forEach(el => counts.set(el.id, (counts.get(el.id) || 0) + 1));
      return [...counts.entries()].filter(([,count]) => count > 1).map(([id]) => id);
    });
    assert.deepEqual(duplicates, [], label + " has unique element IDs");
  }
  await page.goto(base, {waitUntil:"networkidle",timeout:60000});
  assert.match(await page.title(), /Rosendal Heritage Properties/);
  await assertUniqueIds("homepage");
  const desktopOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  assert.equal(desktopOverflow,false,"desktop page has no horizontal overflow");
  await page.screenshot({path:"artifacts/rosendal-desktop.png",fullPage:true});

  await page.locator('[data-filter="small"]').click();
  assert.equal(await page.locator(".staycard:visible").count(),2,"quiet-retreat filter");
  await page.locator('[data-filter="family"]').click();
  assert.equal(await page.locator(".staycard:visible").count(),3,"village-home filter");
  await page.locator('[data-filter="group"]').click();
  assert.equal(await page.locator(".staycard:visible").count(),1,"heritage-landmark filter");
  await page.locator('[data-filter="all"]').click();
  assert.equal(await page.locator(".staycard:visible").count(),6,"all-house filter");

  await page.goto(base + "/stays/the-bank",{waitUntil:"networkidle"});
  assert.match(await page.title(),/The Bank/);
  await assertUniqueIds("property detail");
  assert.ok(await page.getByText("Built in 1911",{exact:false}).count());

  await page.goto(base,{waitUntil:"networkidle"});
  await page.locator("#plannerform").scrollIntoViewIfNeeded();
  const addDays = n => {const d=new Date();d.setDate(d.getDate()+n);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10)};
  await page.locator("#planhouse").selectOption({label:"The Bank"});
  await page.locator("#planguests").selectOption("2");
  await page.locator("#planarrival").fill(addDays(3));
  await page.locator("#plandeparture").fill(addDays(5));
  await page.getByLabel("Wine bar").check();
  await page.getByLabel("Art and gallery").check();
  await page.locator("#plannerform button[type=submit]").click();
  console.log("PLANNER_DIAGNOSTIC",JSON.stringify(await page.evaluate(()=>({arrival:document.querySelector("#planarrival")?.value,departure:document.querySelector("#plandeparture")?.value,formValid:document.querySelector("#plannerform")?.checkValidity(),outputClass:document.querySelector("#planoutput")?.className,errors:[]}))));
  assert.equal(await page.locator("#planoutput").isVisible(),true,"weekend planner builds a plan");
  assert.match(await page.locator("#planheadline").innerText(),/The Bank/);
  await page.locator("#continueplan").click();
  assert.equal(await page.locator("#enquirymodal").evaluate(el=>el.classList.contains("open")),true,"planner continues to enquiry");
  assert.equal(await page.locator("#house").inputValue(),"The Bank");
  assert.equal(await page.locator("#arrival").inputValue(),addDays(3));
  assert.equal(await page.locator("#departure").inputValue(),addDays(5));
  assert.equal(await page.locator("#guests").inputValue(),"2");
  assert.equal(await page.locator("#enquiryform").evaluate(el=>el.checkValidity()),false,"required contact details still required");
  await page.locator("#modalclose").click();

  await page.goto(base+"/enquire?house=The%20Bank&arrival="+addDays(3)+"&departure="+addDays(5)+"&guests=2&ideas=Wine%20bar&trip=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa&experience=approved-experience",{waitUntil:"networkidle"});
  assert.equal(await page.locator("#enquirymodal").evaluate(el=>el.classList.contains("open")),true,"direct enquiry URL opens the form");
  await assertUniqueIds("enquiry modal");
  assert.equal(await page.locator("#house").inputValue(),"The Bank","direct enquiry preselects house");
  assert.equal(await page.locator("#arrival").inputValue(),addDays(3),"direct enquiry preloads arrival");
  assert.equal(await page.locator("#departure").inputValue(),addDays(5),"direct enquiry preloads departure");
  assert.equal(await page.locator("#itineraryid").inputValue(),"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","saved trip reference is carried into the enquiry");
  assert.equal(await page.locator("#experienceid").inputValue(),"approved-experience","approved experience reference is carried into the enquiry");
  assert.equal(await page.locator("#departure").getAttribute("min"),addDays(4),"departure minimum follows prefilled arrival");
  assert.match(await page.locator("#message").inputValue(),/Wine bar/,"shared plan notes arrive in the enquiry");
  await page.keyboard.press("Escape");
  assert.equal(await page.locator("#enquirymodal").evaluate(el=>el.classList.contains("open")),false,"Escape closes enquiry modal");

  await page.goto(base+"/plan?house=The%20Bank&arrival="+addDays(3)+"&departure="+addDays(5)+"&guests=2&idea=Wine%20bar&idea=Art%20and%20gallery",{waitUntil:"networkidle"});
  assert.equal(await page.locator("#planoutput").isVisible(),true,"shareable plan URL rebuilds the itinerary");
  assert.equal(await page.locator("#planparty").innerText(),"2 guests","planner renders the party size separately from the guest selector");
  await assertUniqueIds("planner");
  assert.equal(await page.locator("#planstay").innerText(),"The Bank","shareable plan retains the selected house");
  assert.match(await page.locator("#planexplorenote").innerText(),/Wine bar.*art and gallery/i,"shareable plan retains selected interests");
  assert.equal(await page.locator("#enquirymodal").evaluate(el=>el.classList.contains("open")),false,"shared itinerary does not open an enquiry prematurely");
  await page.locator("#continueplan").click();
  assert.equal(await page.locator("#enquirymodal").evaluate(el=>el.classList.contains("open")),true,"shared itinerary can continue to enquiry");
  assert.equal(await page.locator("#house").inputValue(),"The Bank","shared itinerary preselects house");
  assert.match(await page.locator("#message").inputValue(),/Wine bar.*art and gallery/i,"shared itinerary notes transfer to enquiry");
  await page.locator("#modalclose").click();

  await page.setViewportSize({width:1120,height:900});
  await page.goto(base,{waitUntil:"networkidle"});
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth),false,"1120px layout has no horizontal overflow");
  await page.setViewportSize({width:768,height:900});
  await page.goto(base,{waitUntil:"networkidle"});
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth),false,"768px layout has no horizontal overflow");
  await page.setViewportSize({width:390,height:844});
  await page.goto(base,{waitUntil:"networkidle"});
  const mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  assert.equal(mobileOverflow,false,"390px page has no horizontal overflow");
  await page.locator("#menu").click();
  assert.equal(await page.locator("#navlinks").isVisible(),true,"mobile navigation opens");
  await page.locator("#navlinks a[href='/#planner']").click();
  assert.equal(await page.locator("#navlinks").isVisible(),false,"mobile navigation closes after selection");
  await page.screenshot({path:"artifacts/rosendal-mobile-390.png",fullPage:true});

  await page.setViewportSize({width:375,height:812});
  await page.goto(base,{waitUntil:"networkidle"});
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth),false,"375px layout has no horizontal overflow");

  await page.setViewportSize({width:320,height:740});
  await page.goto(base,{waitUntil:"networkidle"});
  const narrowOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  assert.equal(narrowOverflow,false,"320px page has no horizontal overflow");
  await page.screenshot({path:"artifacts/rosendal-mobile-320.png",fullPage:true});

  await page.goto(base+"/operations",{waitUntil:"networkidle"});
  assert.match(await page.title(),/Field Office/,"standalone host operations application");
  await assertUniqueIds("Field Office");
  assert.equal(await page.locator("#loginview").isVisible(),true,"host login shown before authentication");
  assert.equal(await page.locator("#app").isVisible(),false,"operational data hidden before authentication");
  for (const id of ["page-overview","page-enquiries","page-tasks","page-guestrequests","page-journeys","page-properties","page-experiences","page-activity"]) {
    assert.equal(await page.locator("#"+id).count(),1,"platform module exists: "+id);
  }
  assert.equal(await page.locator("[data-tab]").count(),8,"all platform modules have navigation");
  for (const width of [1440,1120,768,390,375,320]) {
    await page.setViewportSize({width,height:900});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth),false,width+"px Field Office login has no horizontal overflow");
  }
  await page.setViewportSize({width:1440,height:1000});
  await page.screenshot({path:"artifacts/rosendal-field-office-login.png",fullPage:true});
  await page.setViewportSize({width:390,height:844});
  await page.screenshot({path:"artifacts/rosendal-field-office-mobile.png",fullPage:true});
  assert.equal(errors.length,0,"no uncaught browser JavaScript errors: "+errors.join("; "));
  console.log("PASS: public guest discovery, itinerary interactions, direct enquiry handoff, responsive Field Office shell, platform module routes and browser runtime.");
} finally {
  await browser.close();
}
