import { SITE_HTML, MANIFEST, SERVICE_WORKER, FAVICON } from "./site.js";
import { OPERATIONS_HTML, TRIP_HTML, JOURNEY_HTML, EXPERIENCES_HTML } from "./platform-ui.js";
import { HeritagePlatformStore } from "./platform-store.js";
const PROPERTIES=[
 {slug:"post-office",name:"The Post Office",capacity:null,capacityLabel:"Confirm with host",url:"https://rosendalheritageproperties.co.za/index.php/the-post-office"},
 {slug:"the-bank",name:"The Bank",capacity:null,capacityLabel:"Confirm with host",url:"https://rosendalheritageproperties.co.za/index.php/the-bank"},
 {slug:"field-cabin",name:"Field Cabin",capacity:null,capacityLabel:"Confirm with host",url:"https://rosendalheritageproperties.co.za/index.php/field-cabin"},
 {slug:"heita-house",name:"Heita House",capacity:null,capacityLabel:"Confirm with host",url:"https://rosendalheritageproperties.co.za/index.php/heita"},
 {slug:"nagmaal-house",name:"Nagmaal House",capacity:null,capacityLabel:"Confirm with host",url:"https://rosendalheritageproperties.co.za/index.php/nagmaal"},
 {slug:"black-swan",name:"Black Swan",capacity:null,capacityLabel:"Confirm with host",url:"https://rosendalheritageproperties.co.za/index.php/black-swan"}
];
const DETAIL={
 "post-office":{intro:"A landmark with a life before its life as a guest house.",description:"The beautifully restored former Post Office stands in the heart of Rosendal’s heritage district. Its three en-suite bedrooms, large open-plan living space and floor-to-ceiling library make it a memorable base for families and larger groups.",features:["Three en-suite bedrooms","Library and wood stove","Claw-foot baths","Covered back stoep and braai","Borehole and off-road parking"],image:"/media/public/post-office.jpg",capacity:"Capacity to confirm"},
 "the-bank":{intro:"A former banking hall, now a home with a remarkable past.",description:"Built in 1911, the old Barclays Bank is a fine example of Eastern Free State sandstone construction. The house has three bedrooms and two bathrooms, with the third bedroom in a thatched garden cottage.",features:["Three bedrooms","Two bathrooms","Fireplaces and claw-foot bath","Thatched garden cottage","Covered patio and braai"],image:"/media/public/the-bank.jpg",capacity:"Capacity to confirm"},
 "field-cabin":{intro:"A private little world at the edge of the fields.",description:"Field Cabin sits among mature trees and looks over farm fields at the edge of town. Its compact open-plan studio, sleeping loft and outdoor living spaces make it a tucked-away retreat.",features:["Two queen beds","Outdoor shower and claw-foot bath","Hammock and garden","Covered braai veranda","Pet policy to confirm · Wi-Fi"],image:"/media/public/field-cabin.jpg",capacity:"Capacity to confirm"},
 "heita-house":{intro:"A warm welcome in the Metatie section of Mautse.",description:"Heita House is a clean, comfortable and fully equipped self-catering home in the Metatie section of Rosendal’s Mautse township, close to open countryside.",features:["Two double bedrooms","Fully equipped kitchen","Large covered stoep","Braai and landscaped garden","Off-road parking"],image:"/media/public/heita-house.jpg",capacity:"Capacity to confirm"},
 "nagmaal-house":{intro:"A historic home with gardens made for lingering.",description:"Nagmaal House is one of Rosendal’s older residential homes. It has three en-suite bedrooms, four queen beds, a wraparound porch, extensive gardens and a wood-fired hot tub.",features:["Three en-suite bedrooms","Four queen beds","Wood-fired hot tub","Solar power and borehole","Wraparound porch and braai"],image:"/media/public/nagmaal-house.jpg",capacity:"Capacity to confirm"},
 "black-swan":{intro:"A bright village home with a balcony above the rooftops.",description:"Black Swan is a renovated three-bedroom home on a quiet street in central Rosendal. Its mezzanine balcony and covered front stoep look out towards the surrounding mountains.",features:["Three bedrooms","Mezzanine and balcony","Open-plan kitchen and living","Covered stoep and built-in braai","Pet policy to confirm · Free Wi-Fi"],image:"/media/public/black-swan.png",capacity:"Capacity to confirm"}
};
const PUBLIC_ASSETS={
 "post-office.jpg":"https://rosendalheritageproperties.co.za/images/2023/12/07/post-office-banner1.jpg",
 "the-bank.jpg":"https://rosendalheritageproperties.co.za/images/2023/12/07/the-bank-banner.jpg",
 "field-cabin.jpg":"https://rosendalheritageproperties.co.za/images/2026/03/11/field-cabin-1.jpg",
 "heita-house.jpg":"https://rosendalheritageproperties.co.za/images/2023/12/07/heita-house-banner.jpg",
 "nagmaal-house.jpg":"https://rosendalheritageproperties.co.za/images/2024/04/15/nagmaal.jpg",
 "black-swan.png":"https://rosendalheritageproperties.co.za/images/2025/06/25/black-swan.png",
 "postoffice-map.jpg":"https://rosendalheritageproperties.co.za/images/2023/12/07/postoffice-map.jpg"
};
const json=(d,s=200)=>new Response(JSON.stringify(d),{status:s,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff"}});
const html=(s,cache="no-cache, must-revalidate",extra={})=>new Response(s,{headers:Object.assign({"content-type":"text/html; charset=utf-8","cache-control":cache,"x-content-type-options":"nosniff","referrer-policy":"strict-origin-when-cross-origin","permissions-policy":"camera=(),microphone=(),geolocation=()","content-security-policy":"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: https://rosendalheritageproperties.co.za; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"},extra)});
const clean=(v,n)=>String(v||"").trim().slice(0,n);
async function clientHash(r){const ip=r.headers.get("cf-connecting-ip")||"unknown",digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(ip));return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("").slice(0,32)}
function equalSecret(a,b){if(typeof a!=="string"||typeof b!=="string"||a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0}
function isAdmin(r,e){const h=r.headers.get("authorization")||"";return equalSecret(h.startsWith("Bearer ")?h.slice(7):"",e.ADMIN_TOKEN||"")}
async function platformStub(env){
 if(!env.PLATFORM)throw new Error("Platform database binding is missing.");
 const id=env.PLATFORM.idFromName("rosendal-heritage-primary");
 return env.PLATFORM.get(id);
}
async function ensurePlatform(env){
 const stub=await platformStub(env);
 const properties=PROPERTIES.map(p=>({slug:p.slug,name:p.name,sourceUrl:p.url}));
 const response=await stub.fetch(new Request("https://platform.internal/bootstrap",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({properties,experiences:[]})}));
 if(!response.ok)throw new Error("Platform catalogue initialisation failed.");
}
async function platformCall(env,path,method="GET",body){
 const stub=await platformStub(env);
 const init={method,headers:{"content-type":"application/json"}};
 if(body!==undefined)init.body=JSON.stringify(body);
 return stub.fetch(new Request("https://platform.internal"+path,init));
}
async function rateLimit(r,e,scope="public",limit=4,windowSeconds=60){
 try{const response=await platformCall(e,"/rate-limit","POST",{key:scope+":"+await clientHash(r),limit,windowSeconds});if(!response.ok)return null;const result=await response.json();return result.allowed===true}catch{return null}
}
function validDate(s){if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const d=new Date(s+"T12:00:00");return !Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===s}
async function handle(request,env){
 const url=new URL(request.url),path=url.pathname;
 if(request.method==="OPTIONS")return new Response(null,{status:204,headers:{"allow":"GET, POST, PATCH, OPTIONS","access-control-allow-origin":url.origin,"access-control-allow-methods":"GET,POST,PATCH,OPTIONS","access-control-allow-headers":"Content-Type,Authorization","vary":"Origin"}});
 if(path==="/api/health"){try{const platform=await platformCall(env,"/health"),state=await platform.json();return json({ok:true,service:"rosendal-heritage-properties",version:"3.0.0",storage:{enquiries:!!env.PLATFORM,media:!!env.MEDIA},platform:state})}catch{return json({ok:false,service:"rosendal-heritage-properties",error:"Platform storage unavailable."},503)}}
 if(path==="/api/properties")return json({properties:PROPERTIES});
 if(path==="/manifest.webmanifest")return new Response(MANIFEST,{headers:{"content-type":"application/manifest+json","cache-control":"public,max-age=3600"}});
 if(path==="/robots.txt")return new Response("User-agent: *\nAllow: /\nDisallow: /studio\nDisallow: /operations\nDisallow: /journey\nDisallow: /trip\nDisallow: /enquire\nDisallow: /plan\nDisallow: /api/\nSitemap: "+url.origin+"/sitemap.xml",{headers:{"content-type":"text/plain; charset=utf-8","cache-control":"public,max-age=3600"}});
 if(path==="/sitemap.xml"){const paths=["/","/experiences","/stays/post-office","/stays/the-bank","/stays/field-cabin","/stays/heita-house","/stays/nagmaal-house","/stays/black-swan"];const xml='<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+paths.map(p=>"<url><loc>"+url.origin+p+"</loc></url>").join("")+"</urlset>";return new Response(xml,{headers:{"content-type":"application/xml; charset=utf-8","cache-control":"public,max-age=3600"}})}
 if(path==="/favicon.svg")return new Response(FAVICON,{headers:{"content-type":"image/svg+xml","cache-control":"public,max-age=86400"}});
 if(path==="/sw.js")return new Response(SERVICE_WORKER,{headers:{"content-type":"application/javascript","service-worker-allowed":"/","cache-control":"no-cache"}});
 if(path==="/api/enquiries"&&request.method==="POST"){
  let body;try{const raw=await request.text();if(raw.length>12000)return json({error:"Your message is too long."},413);body=JSON.parse(raw)}catch{return json({error:"Please check the form and try again."},400)}
  if(clean(body.website,200))return json({ok:true,reference:""} ,201);
  const name=clean(body.name,90),email=clean(body.email,160).toLowerCase(),phone=clean(body.phone,35),property=clean(body.property,40),arrival=clean(body.arrival,10),departure=clean(body.departure,10),guests=Number(body.guests),pets=clean(body.pets,20),message=clean(body.message,1200);
  const selected=PROPERTIES.find(p=>p.name===property);
  if(name.length<2||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||phone.replace(/\D/g,"").length<7||(!selected&&property!=="Help me choose")||!["No","Yes","Ask me"].includes(pets)||!validDate(arrival)||!validDate(departure)||departure<=arrival||!Number.isInteger(guests)||guests<1||guests>12)return json({error:"Please check your name, email, phone, house, dates and guest count."},422);
  const today=new Date().toISOString().slice(0,10);if(arrival<today)return json({error:"Arrival must be today or a future date."},422);
  const allowed=await rateLimit(request,env,"guest-enquiry",4,60);if(allowed===false)return json({error:"Please wait a moment before sending another enquiry."},429);if(allowed===null)return json({error:"The enquiry service is temporarily unavailable."},503);
  const reference=crypto.randomUUID().replaceAll("-","").slice(0,10).toUpperCase();
  const record={reference,name,email,phone,property,arrival,departure,guests,pets,message,status:"new",createdAt:new Date().toISOString(),source:"rosendal-heritage-public-site"};
  await ensurePlatform(env);
  const stored=await platformCall(env,"/enquiries","POST",{name,email,phone,property,arrival,departure,guests,pets,message,itineraryId:clean(body.itineraryId,80),experienceRef:clean(body.experienceRef,100),source:"public_site"});
  return stored;
 }

 if(path.startsWith("/api/platform/")){
  const subpath=path.slice("/api/platform".length)+url.search,method=request.method.toUpperCase();
  const publicRoute=(method==="POST"&&subpath==="/itineraries")||
   (method==="GET"&&/^\/itineraries\/[a-f0-9]{48}$/i.test(subpath))||
   (method==="GET"&&subpath==="/public/experiences")||
   (method==="GET"&&/^\/guest-journeys\/[a-f0-9]{48}$/i.test(subpath))||
   (method==="POST"&&/^\/guest-journeys\/[a-f0-9]{48}\/requests$/i.test(subpath));
  if(!publicRoute&&!isAdmin(request,env))return json({error:"Unauthorised."},401);
  if(publicRoute&&method==="POST"){const allowed=await rateLimit(request,env,"platform-public",4,60);if(allowed===false)return json({error:"Please wait before trying again."},429);if(allowed===null)return json({error:"The platform service is temporarily unavailable."},503)}
  try{await ensurePlatform(env);return await platformCall(env,subpath,method,["POST","PATCH","PUT"].includes(method)?await request.json():undefined)}
  catch(error){return json({error:"The platform service is temporarily unavailable."},503)}
 }
 if(path==="/api/admin/session"&&request.method==="POST"){
  const allowed=await rateLimit(request,env,"admin-login",6,900);
  if(allowed===false)return json({error:"Too many attempts. Please wait before trying again."},429);
  if(allowed===null)return json({error:"The login service is temporarily unavailable."},503);
  return isAdmin(request,env)?json({ok:true}):json({error:"Access code not recognised."},401);
 }
 if(path==="/api/admin/enquiries"&&request.method==="GET"){
  if(!isAdmin(request,env))return json({error:"Unauthorised."},401);
  const page=await env.ENQUIRIES.list({prefix:"enquiry:",limit:1000});
  const rows=await Promise.all(page.keys.map(async k=>{const v=await env.ENQUIRIES.get(k.name);try{return v?JSON.parse(v):null}catch{return null}}));
  rows.sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)));
  return json({enquiries:rows.filter(Boolean),complete:!!page.list_complete});
 }
 if(path.startsWith("/api/admin/enquiries/")&&request.method==="PATCH"){
  if(!isAdmin(request,env))return json({error:"Unauthorised."},401);
  let body;try{body=await request.json()}catch{return json({error:"Invalid request."},400)}
  if(!["new","contacted","confirmed","closed"].includes(body.status))return json({error:"Invalid status."},422);
  const reference=path.slice("/api/admin/enquiries/".length);if(!/^[A-F0-9]{10}$/.test(reference))return json({error:"Not found."},404);
  const key="enquiry:"+reference,stored=await env.ENQUIRIES.get(key);if(!stored)return json({error:"Not found."},404);
  const record=JSON.parse(stored);record.status=body.status;record.updatedAt=new Date().toISOString();
  await env.ENQUIRIES.put(key,JSON.stringify(record),{expirationTtl:31536000});return json({ok:true,enquiry:record});
 }
 if(path==="/api/admin/media"&&request.method==="POST"){
  if(!isAdmin(request,env))return json({error:"Unauthorised."},401);
  let data;try{data=await request.formData()}catch{return json({error:"Invalid upload."},400)}
  const file=data.get("file");if(!file||typeof file.arrayBuffer!=="function"||!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>8388608)return json({error:"Choose a JPG, PNG or WebP image under 8 MB."},422);
  const ext={"image/jpeg":"jpg","image/png":"png","image/webp":"webp"}[file.type],key="uploads/"+Date.now()+"-"+crypto.randomUUID().slice(0,8)+"."+ext;
  await env.MEDIA.put(key,await file.arrayBuffer(),{httpMetadata:{contentType:file.type}});return json({ok:true,key,url:"/media/"+key},201);
 }
 if(path.startsWith("/media/public/")&&request.method==="GET"){
  const name=decodeURIComponent(path.slice("/media/public/".length)),origin=PUBLIC_ASSETS[name];
  if(!origin)return new Response("Not found",{status:404});
  const key="public/"+name,cached=await env.MEDIA.get(key);
  if(cached)return new Response(cached.body,{headers:{"content-type":cached.httpMetadata?.contentType||"image/jpeg","cache-control":"public,max-age=31536000,immutable","etag":cached.httpEtag,"x-content-type-options":"nosniff"}});
  const upstream=await fetch(origin,{headers:{"accept":"image/avif,image/webp,image/*,*/*;q=0.8"}});
  if(!upstream.ok)return json({error:"The original property image is temporarily unavailable."},502);
  const contentType=upstream.headers.get("content-type")||"application/octet-stream";
  if(!contentType.startsWith("image/"))return json({error:"The source did not return an image."},502);
  const body=await upstream.arrayBuffer();await env.MEDIA.put(key,body,{httpMetadata:{contentType}});
  return new Response(body,{headers:{"content-type":contentType,"cache-control":"public,max-age=31536000,immutable","x-content-type-options":"nosniff"}});
 }
 if(path.startsWith("/media/")&&request.method==="GET"){
  const key=decodeURIComponent(path.slice(7));if(!key||key.includes("..")||!/^uploads\/[a-zA-Z0-9._/-]+$/.test(key))return new Response("Not found",{status:404});
  const obj=await env.MEDIA.get(key);if(!obj)return new Response("Not found",{status:404});
  return new Response(obj.body,{headers:{"content-type":obj.httpMetadata?.contentType||"application/octet-stream","cache-control":"public,max-age=86400","etag":obj.httpEtag,"x-content-type-options":"nosniff"}});
 }
 if(path==="/operations"||path==="/operations/")return html(OPERATIONS_HTML,"no-store");
 if(path==="/experiences"||path==="/experiences/")return html(EXPERIENCES_HTML,"no-store");
 if(path==="/studio"||path==="/studio/")return Response.redirect(url.origin+"/operations",308);
 if(path.startsWith("/trip/")&&/^\/trip\/[a-f0-9]{48}$/i.test(path))return html(TRIP_HTML,"no-store",{"x-robots-tag":"noindex, nofollow"});
 if(path.startsWith("/journey/")&&/^\/journey\/[a-f0-9]{48}$/i.test(path))return html(JOURNEY_HTML,"no-store",{"x-robots-tag":"noindex, nofollow"});
 if(path.startsWith("/stays/")){
  const slug=path.slice("/stays/".length).replace(/\/$/,""),p=PROPERTIES.find(x=>x.slug===slug),detail=DETAIL[slug];
  if(!p||!detail)return html(SITE_HTML);
  const features=detail.features.map(f=>"<li>"+f+"</li>").join("");
  const page='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#171916"><title>'+p.name+' · Rosendal Heritage Properties</title><link rel="icon" href="/favicon.svg" type="image/svg+xml"><link href="https://fonts.googleapis.com/css2?family=DM+Mono:wght@400;500&family=DM+Sans:wght@400;600;700;800&family=Playfair+Display:ital,wght@0,500;1,500&display=swap" rel="stylesheet"><style>body{margin:0;background:#f2f0e9;color:#171916;font-family:"DM Sans",Arial,sans-serif}.shell{width:min(1200px,calc(100% - 40px));margin:auto}.head{background:#171916;color:#fff;padding:20px 0}.head a{color:#d4b66f;text-decoration:none;font:10px "DM Mono",monospace;text-transform:uppercase;letter-spacing:.1em}.hero{background:#171916;color:#fff;padding:62px 0}.eyebrow{color:#e14f36;font:10px "DM Mono",monospace;letter-spacing:.12em;text-transform:uppercase}.hero h1{font:clamp(52px,8vw,100px)/.9 "DM Sans",sans-serif;font-weight:800;letter-spacing:-.08em;text-transform:uppercase;margin:18px 0}.hero p{font:18px/1.6 "Playfair Display",serif;color:#d4d1c8;max-width:680px}.content{padding:65px 0}.grid{display:grid;grid-template-columns:1.1fr .9fr;gap:45px}.photo{width:100%;height:540px;object-fit:cover}.copy h2{font:38px "Playfair Display",serif;font-weight:500}.copy p{font:16px/1.7 "Playfair Display",serif;color:#5d5f56}.facts{display:grid;grid-template-columns:1fr 1fr;border-top:1px solid #ccc;padding:18px 0}.facts li{font:13px/1.5 "DM Sans",sans-serif;padding:9px 0}.btn{display:inline-block;background:#e14f36;color:#fff;padding:16px 20px;text-decoration:none;font:10px "DM Mono",monospace;letter-spacing:.1em;text-transform:uppercase;margin-top:15px}@media(max-width:700px){.grid{grid-template-columns:1fr}.photo{height:340px}}</style></head><body><header class="head"><div class="shell"><a href="/">← Rosendal Heritage Properties</a></div></header><section class="hero"><div class="shell"><div class="eyebrow">The house collection / '+String(p.capacityLabel)+' guests</div><h1>'+p.name+'</h1><p>'+detail.intro+'</p></div></section><main class="shell content"><div class="grid"><img class="photo" src="'+detail.image+'" alt="'+p.name+' at Rosendal"><div class="copy"><div class="eyebrow">A closer look</div><h2>'+detail.capacity+' · Self-catering</h2><p>'+detail.description+'</p><ul class="facts">'+features+'</ul><a class="btn" href="/enquire?house='+encodeURIComponent(p.name)+'">Enquire about this house ↗</a><p style="font:10px/1.5 monospace;color:#777">Published details are subject to host confirmation. This enquiry is not a booking.</p></div></div></main></body></html>';
  return html(page);
 }
 if(path==="/enquire"||path==="/plan")return html(SITE_HTML,"no-store",{"x-robots-tag":"noindex, nofollow"});
 return html(SITE_HTML);
}
export { HeritagePlatformStore };
export default {async fetch(request,env){try{return await handle(request,env)}catch(error){return json({error:"Unexpected service error. Please try again or contact the guest-house team."},500)}}};
