import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { DeliveryError } from "@local/newsletter-studio/provider";
import "../mentoring/server/typescript-loader.mjs";

const fixture = "data:text/javascript," + encodeURIComponent(`
  export const calls = [];
  export const provider = {mode:"local"};
  export const failures = [];
  export const sendConfirmation = async (pending,url) => {
    calls.push(["email",pending,url]);
    if (failures.length) throw failures.shift();
  };
  export const forms = { async register(org,input,key) { calls.push(["register",input,key]); } };
  export const audience = {
    canSendConfirmation: async () => true,
    async requestSignup(org,input,key) {
      calls.push(["signup",input,key]);
      return input.email.startsWith("new") ? {...input,token:"t".repeat(43)} : null;
    },
    async unsubscribe(org,token) { calls.push(["unsubscribe",token]); return true; },
    async updatePreferences(org,token,values) { calls.push(["preferences",token,values]); return true; },
    async confirm(org,token) { calls.push(["confirm",token]); return token.startsWith("t"); },
  };
`);
const hook = registerHooks({
  resolve(id, context, next) {
    if (["@/lib/newsletter/services","@/lib/newsletter/provider","@/lib/newsletter/forms"].includes(id)) return {shortCircuit:true,url:fixture};
    return next(id,context);
  },
});
const { calls, provider, failures, audience } = await import(fixture);
const route = await import("../../app/api/newsletter/[action]/route.ts");
hook.deregister();
const origin = "http://localhost:3010";
const token = "t".repeat(43);
function post(path, values, headers = {}) {
  const action = path.split("?")[0];
  const body = typeof values === "string" ? values : JSON.stringify(values);
  return route.POST(new Request(origin + "/api/newsletter/" + path, {
    method:"POST", body, headers:{origin,"content-type":"application/json",...headers},
  }), {params:Promise.resolve({action})});
}

test("explicit opt-in only, no address disclosure or confirmation link in response", async () => {
  calls.length = 0;
  delete process.env.NEWSLETTER_PUBLIC_ORIGIN;
  const signup = {email:"new@example.org",language:"en",consent:true};
  assert.equal((await post("subscribe",{...signup,consent:false})).status,400);
  assert.equal((await post("subscribe",signup,{origin:"https://unrelated.example"})).status,403);
  provider.mode="disabled";
  assert.equal((await post("subscribe",signup)).status,503);
  assert.deepEqual(calls,[]);
  provider.mode="local";
  const applied = await post("subscribe",signup);
  assert.equal(applied.status,200);
  assert.match(applied.headers.get("cache-control"),/no-store/);
  assert.equal(calls[0][1].source,"website-footer");
  assert.equal(calls[1][2],origin + "/en/newsletter/confirm?token=" + token);
  const existing = await post("subscribe",{...signup,email:"existing@example.org"});
  assert.deepEqual(await applied.json(),{ok:true});
  assert.deepEqual(await existing.json(),{ok:true});
  assert.equal(calls.filter(([action])=>action==="email").length,1);
});

test("confirmation retries reuse the same private link and stop when consent changes", async (t) => {
  const log = t.mock.method(console, "error", () => {});
  const signup = {email:"new@example.org",language:"en",consent:true};
  const temporary = new DeliveryError("resend_uncertain", true, true);
  const permanent = new DeliveryError("failure", false);
  for (const [errors, allowed, attempts] of [
    [[temporary], true, 2],
    [[temporary, temporary], true, 2],
    [[permanent], true, 1],
    [[temporary], false, 1],
  ]) {
    calls.length = 0;
    failures.splice(0, failures.length, ...errors);
    const check = t.mock.method(audience, "canSendConfirmation", async () => allowed);
    const response = await post("subscribe", signup);
    assert.deepEqual(await response.json(), {ok:true});
    const sent = calls.filter(([action]) => action === "email");
    assert.equal(sent.length, attempts);
    if (attempts > 1) assert.deepEqual(sent[0], sent[1]);
    assert.equal(check.mock.callCount(), errors[0].retryable ? 1 : 0);
    check.mock.restore();
  }
  const failuresLogged = log.mock.calls.filter(call => call.arguments[0] === "Newsletter confirmation delivery failed.");
  assert.deepEqual(failuresLogged.map(call => call.arguments), [
    ["Newsletter confirmation delivery failed."],
    ["Newsletter confirmation delivery failed."],
  ]);
});

test("only explicit confirmation and validated preferences change a subscription", async () => {
  calls.length=0;
  assert.equal(route.GET,undefined);
  assert.equal((await post("confirm",{token:"bad"})).status,400);
  assert.equal((await post("preferences",{token,topics:["secret"],language:"en"})).status,400);
  assert.deepEqual(calls,[]);
  assert.equal((await post("confirm",{token:"x".repeat(43)})).status,410);
  assert.equal((await post("confirm",{token})).status,200);
  assert.equal((await post("preferences",{token,topics:["events"],language:"he"})).status,200);
  assert.deepEqual(calls.at(-1),["preferences",token,{language:"he",topics:["events"]}]);
  assert.equal((await post("unsubscribe",{token})).status,200);
});

test("one-click unsubscribe accepts the mail provider POST without a browser session", async () => {
  calls.length=0;
  const body="List-Unsubscribe=One-Click";
  const headers={origin:"","content-type":"application/x-www-form-urlencoded","content-length":String(body.length)};
  const path="unsubscribe?token="+token;
  assert.equal((await post(path,"List-Unsubscribe=Other",headers)).status,400);
  assert.equal((await post(path+"&token="+token,body,headers)).status,400);
  assert.deepEqual(calls,[]);
  assert.equal((await post(path,body,headers)).status,200);
  const chunked = { "content-type":"application/x-www-form-urlencoded" };
  assert.equal((await post(path,body,chunked)).status,200);
  assert.equal((await post(path,body + "&a=" + "a".repeat(4096),chunked)).status,400);
  const form = new FormData();
  form.set("List-Unsubscribe","One-Click");
  const request = new Request(origin + "/api/newsletter/" + path, {method:"POST",body:form});
  assert.equal((await route.POST(request,{params:Promise.resolve({action:"unsubscribe"})})).status,200);
  assert.deepEqual(calls,[["unsubscribe",token],["unsubscribe",token],["unsubscribe",token]]);
});

test("public forms keep registration and subscription consent separate", async () => {
  calls.length=0;
  const id = crypto.randomUUID();
  const signup = {email:"existing@example.org",language:"he",consent:true,formId:id};
  assert.equal((await post("subscribe",{...signup,source:"other"})).status,400);
  assert.equal((await post("subscribe",{...signup,formId:"invalid"})).status,400);
  assert.equal((await post("subscribe",signup)).status,200);
  assert.equal(calls[0][1].source,"form:" + id);
  const event = {id,name:"Sample",email:signup.email,consent:true};
  assert.equal((await post("register",event,{origin:"https://cross-origin.example"})).status,403);
  assert.equal((await post("register",event)).status,200);
  assert.deepEqual(calls.map(([action])=>action),["signup","register"]);
  assert.deepEqual(calls[1][1],event);
});
