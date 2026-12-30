import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import "../mentoring/server/typescript-loader.mjs";

const { contactLinks, socialLinks } = await import("../../lib/contact.ts");
const { getDictionary } = await import("../../i18n/dictionaries.ts");
const { contactPageGraph } = await import("../../lib/structured-data.ts");

test("the office accepts calls and WhatsApp, while general inquiries go to the WhatsApp desk", () => {
  assert.equal(contactLinks.phone, "tel:+972587575290");
  assert.equal(contactLinks.officeWhatsapp, "https://wa.me/972587575290");
  assert.equal(contactLinks.whatsapp, "https://wa.me/972553070928");
  assert.equal(socialLinks.whatsapp, contactLinks.whatsapp);

  for (const locale of ["he", "en"]) {
    const dict = getDictionary(locale);
    const details = dict.contact.details;
    assert.equal(details.phone, "058-757-5290");
    assert.equal(details.hotline, "055-307-0928");
    if (locale === "he") {
      assert.equal(details.phoneLabel, "משרדי העמותה");
      assert.equal(details.hotlineLabel, "מוקד פניות ותרומות – וואטסאפ");
    }
    const org = contactPageGraph(locale, dict)["@graph"].find((node) => node["@type"] === "NGO");
    assert.equal(org.telephone, contactLinks.phone.slice(4));
    assert.ok(org.contactPoint.some((point) => point.telephone === org.telephone && point.url === contactLinks.officeWhatsapp));
    assert.ok(org.contactPoint.some((point) => point.url === contactLinks.whatsapp && !point.telephone));
  }
});

test("public flyer and contact reference use the same destinations as the site", () => {
  const flyers = readFileSync(new URL("../../public/flyers/index.html", import.meta.url), "utf8");
  const reference = readFileSync(new URL("../../public/llms.txt", import.meta.url), "utf8");
  const posters = flyers.split('<article class="poster ').slice(1);
  assert.ok(posters.length);
  for (const poster of posters) {
    assert.ok(poster.includes(contactLinks.phone));
    assert.ok(poster.includes(contactLinks.officeWhatsapp));
    assert.ok(poster.includes(getDictionary("he").contact.details.phone));
  }
  assert.ok(reference.includes("+972-58-757-5290"));
  assert.ok(reference.includes("+972-55-307-0928"));
});
