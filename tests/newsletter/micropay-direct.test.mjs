import assert from "node:assert/strict";
import { randomBytes, createHash } from "node:crypto";
import { registerHooks } from "node:module";
import test from "node:test";
import "../mentoring/server/typescript-loader.mjs";

const stub = "data:text/javascript," + encodeURIComponent(`
  export const ORGANIZATION_ID = "tenant";
  export const state = {};
  export const applyMicropayBlock = async phone => state.blocks.push(phone);
  export const sms = { async receipt(...args) { state.calls.push(args); return state.matched; } };
  export const withTransaction = async run => run({query:async (sql,params) => {
    state.params.push(params);
    if(state.error)throw new Error("private");
    return {rowCount:state.pending?1:0};
  }});
`);
const hook = registerHooks({
  resolve(name, context, next) {
    if (name === "@/lib/newsletter/micropay-block" || name === "@/lib/newsletter/sms-services" || name === "@/lib/mentoring/server/db") return { shortCircuit: true, url: stub };
    return next(name, context);
  },
});
const { state } = await import(stub);
const { POST } = await import("../../app/api/newsletter/micropay/route.ts");
const { POST: blocks } = await import("../../app/api/newsletter/micropay/blocks/route.ts");
hook.deregister();

const origin = "192.0.2.42";
const event = {type:"pushreg",msgid:"348812",phone:"0541234567",status:"ok",cid:"4475",net:"1"};
function call(ip = origin, body = event) {
  return POST(new Request("https://example.test/api/newsletter/micropay", {
    method:"POST", body:JSON.stringify(body), headers:{
      "content-type":"application/json", "x-forwarded-for":origin, "x-real-ip":origin,
      ...(ip && {"x-vercel-forwarded-for":ip}),
    },
  }));
}
test.beforeEach(() => {
  delete process.env.NEWSLETTER_MICROPAY_DELIVERY_SHA256;
  delete process.env.NEWSLETTER_MICROPAY_BLOCKS_SHA256;
  Object.assign(state,{blocks:[], matched:true, pending:false, error:false, calls:[], params:[]});
  Object.assign(process.env,{VERCEL:"1",VERCEL_ENV:"production",NEWSLETTER_MICROPAY_CALLBACK_IPS:origin});
});

test("direct receipts require production ingress and an explicit, valid source list", async () => {
  for (const value of ["", "*", "192.0.2.0/24", origin + ",", origin + ",invalid"]) {
    process.env.NEWSLETTER_MICROPAY_CALLBACK_IPS=value;
    assert.equal((await call()).status,503);
  }
  process.env.NEWSLETTER_MICROPAY_CALLBACK_IPS=origin;
  for(const value of ["", "192.0.2.43", origin + ", 192.0.2.43"]) assert.equal((await call(value)).status,403);
  process.env.VERCEL_ENV="preview";
  assert.equal((await call()).status,503);
  process.env.VERCEL_ENV="production";
  delete process.env.VERCEL;
  assert.equal((await call()).status,503);
  assert.deepEqual(state.params,[]);
  assert.deepEqual(state.calls,[]);
});

test("ignore replies and reject malformed or oversized reports before database access", async () => {
  assert.equal((await call(origin,{type:"momt"})).status,200);
  for(const patch of [{phone:"123"},{msgid:1},{status:"sent"},{extra:"x".repeat(4096)}]) {
    assert.equal((await call(origin,{...event,...patch})).status,400);
  }
  assert.deepEqual(state.params,[]);
  assert.deepEqual(state.calls,[]);
});

test("match only the Studio task and normalized phone, retry races, discard unrelated account traffic", async () => {
  process.env.NEWSLETTER_MICROPAY_CALLBACK_IPS="192.0.2.43, " + origin;
  for(const status of ["ok","nd"]) {
    const response=await call(origin,{...event,status,organizationId:"wrong"});
    assert.equal(response.status,200);
    assert.equal(await response.text(),"");
    assert.match(response.headers.get("cache-control"),/no-store/);
    assert.deepEqual(state.params.at(-1),["tenant","+972541234567"]);
    assert.deepEqual(state.calls.at(-1),["tenant",{providerId:"348812",phone:"+972541234567",status:status==="ok"?"delivered":"failed"}]);
  }
  state.matched=false;
  assert.equal((await call()).status,200);
  state.pending=true;
  const delayed=await call();
  assert.equal(delayed.status,503);
  assert.equal(delayed.headers.get("retry-after"),"30");
  state.error=true;
  const failed=await call();
  assert.equal(failed.status,503);
  assert.equal(await failed.text(),"");
});

const deliveryKey = randomBytes(32).toString("hex");
const blockKey = randomBytes(32).toString("hex");
const hash = key => createHash("sha256").update(key).digest("hex");
function configure() {
  delete process.env.NEWSLETTER_MICROPAY_CALLBACK_IPS;
  process.env.NEWSLETTER_MICROPAY_DELIVERY_SHA256 = hash(deliveryKey);
  process.env.NEWSLETTER_MICROPAY_BLOCKS_SHA256 = hash(blockKey);
}
function keyed(handler, key, body, ip = origin) {
  return handler(new Request("https://example.test/api/newsletter/micropay?key=" + key, {
    method:"POST", headers:{"content-type":"application/json","x-vercel-forwarded-for":ip},
    body: JSON.stringify(body),
  }));
}
test("a dedicated callback key is scoped, mandatory and additive to IP checks", async () => {
  configure();
  for (const invalid of ["", blockKey, deliveryKey + "&key=" + deliveryKey, hash(deliveryKey)]) {
    assert.equal((await keyed(POST, invalid, event)).status, 403);
  }
  assert.equal((await keyed(blocks, deliveryKey, event)).status, 403);
  assert.equal((await call()).status, 403);
  process.env.NEWSLETTER_MICROPAY_CALLBACK_IPS = origin;
  assert.equal((await keyed(POST, deliveryKey, event,"192.0.2.44")).status,403);
  assert.equal((await keyed(POST, blockKey, event)).status,403);
  assert.equal(state.calls.length,0);
  assert.equal((await keyed(POST, deliveryKey, event)).status,200);
  delete process.env.NEWSLETTER_MICROPAY_CALLBACK_IPS;
  assert.equal((await keyed(POST, deliveryKey, event)).status,200);
  assert.equal(state.calls.length,2);
  for (const bad of ["", "bad", hash(blockKey)]) {
    process.env.NEWSLETTER_MICROPAY_DELIVERY_SHA256 = bad;
    assert.equal((await keyed(POST, deliveryKey, event)).status,503);
  }
  assert.equal(state.calls.length,2);
});
test("block callbacks check current outbound status with Micropay and never resubscribe", async t => {
  configure();
  const phone = "0541234567";
  const block = {type:"blocklist", event:"new", phone, suid:"0", smsout:"1",note:"ignored"};
  const send = patch => keyed(blocks,blockKey,{...block,...patch});
  const token = randomBytes(32).toString("hex");
  delete process.env.MENTORING_MICROPAY_TOKEN;
  let result = {phone, smsout:1, level:"account"};
  const check = t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(url,"https://www.micropay.co.il/extApi/blockList.php");
    assert.equal(init.method,"POST");
    assert.equal(init.redirect,"error");
    assert.deepEqual(JSON.parse(init.body), {token,act:"check",list:phone});
    return Response.json({status:1,action:"check",message:"OK",data:{invalid:[],results:[result]}});
  });
  assert.equal((await send({})).status,503);
  process.env.MENTORING_MICROPAY_TOKEN = token;
  for (const patch of [{smsout:"0"},{suid:"25"},{phone:"447911123456"}]) assert.equal((await send(patch)).status,200);
  for (const patch of [{smsout:1},{event:"delete"},{type:"pushreg"},{note:"a".repeat(4096)}]) assert.equal((await send(patch)).status,400);
  assert.equal(check.mock.callCount(),0);
  result = {phone,smsout:0,level:"none"};
  assert.equal((await send({})).status,200);
  result = {phone:"0500000000",smsout:1,level:"account"};
  assert.equal((await send({})).status,503);
  result = {phone,smsout:1,level:"account",extra:"a".repeat(8192)};
  assert.equal((await send({})).status,503);
  result = {phone,smsout:1,level:"unknown"};
  assert.equal((await send({})).status,503);
  result = {phone,smsout:1,level:"subuser"};
  assert.equal((await send({})).status,200);
  assert.deepEqual(state.blocks,[]);
  result = {phone,smsout:1,level:"account"};
  assert.equal((await send({event:"update"})).status,200);
  assert.deepEqual(state.blocks,["+972541234567"]);
  check.mock.mockImplementation(async () => Response.json({status:0,message:"ERROR"}));
  assert.equal((await send({})).status,503);
  assert.equal(state.blocks.length,1);
  check.mock.restore();
});
