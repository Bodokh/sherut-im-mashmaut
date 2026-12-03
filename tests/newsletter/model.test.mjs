import assert from "node:assert/strict";
import test from "node:test";
import { z } from "zod";
import { contentSchema } from "../../lib/newsletter/model.ts";

const copy = { title: "מפגש", body: "שורה אחת\n\nAnother line" };
const photo = { image: 1, alt: "A gathering" };
const button = { action: "לפרטים", url: "https://www.imashmaut.co.il/lectures" };
const issue = {
  language: "he", subject: "מה חדש? 📬", preheader: "",
  blocks: [
    { type: "hero", ...copy, ...photo, eyebrow: "חדשות" },
    { type: "text", ...copy },
    { type: "split", ...copy, ...photo, reverse: true },
    { type: "quote", body: "A question", caption: "Discuss" },
    { type: "gallery", ...photo, image2: 8, alt2: "A speaker" },
    { type: "photo", image: "https://images.example.org/meeting.jpg", alt: "A talk", wide: true },
    { type: "callout", ...copy, ...button },
    { type: "html", html: '<div dir="rtl"><strong>מפגש</strong></div>' },
  ],
};
const valid = (change) => contentSchema.safeParse({ ...issue, ...change }).success;

test("all eight block types work in both languages and expose a strict MCP input schema", () => {
  for (const language of ["he", "en"]) {
    const draft = { ...issue, language };
    assert.deepEqual(contentSchema.parse(draft), draft);
  }
  const json = z.toJSONSchema(contentSchema, { io: "input" });
  assert.equal(json.additionalProperties, false);
  assert.deepEqual(json.properties.language.enum, ["he", "en"]);
});

test("draft content cannot set delivery details, invalid HTML or protected branding", () => {
  for (const change of [
    { language: "fr" }, { subject: "  " }, { subject: "Hello\r\nBcc: x" }, { preheader: "x\0" },
    { send: true }, { recipients: [] }, { footer: "Replacement" }, { blocks: [] },
    { blocks: [{ type: "html", body: "HTML" }] }, { blocks: [{ type: "text", ...copy, html: "HTML" }] },
  ]) assert.equal(valid(change), false);
});

test("links require paired labels and HTTPS destinations, images need descriptions", () => {
  const link = { type: "text", ...copy };
  const image = { type: "photo", ...photo };
  const blocks = [
    { ...link, action: "Read" }, { ...link, url: button.url },
    { ...image, alt: "  " }, { type: "gallery", ...photo, image2: 2 },
    ...[0, 9, 1.5].map((value) => ({ ...image, image: value })),
  ];
  for (const url of ["javascript:alert(1)", "data:text/plain,hello", "http://example.org", "https:bad", "https://example.org/\0", "https://example.org/\ud800", "https://a:b@example.org"]) {
    blocks.push({ ...link, action: "Read", url }, { ...image, image: url });
  }
  for (const block of blocks) assert.equal(valid({ blocks: [block] }), false, JSON.stringify(block));
});

test("bounds individual fields, section count and serialized UTF-8 size", () => {
  const quote = { type: "quote", body: "א".repeat(10_000) };
  assert.equal(valid({ blocks: [quote] }), true);
  assert.equal(valid({ blocks: [{ ...quote, body: quote.body + "א" }] }), false);
  assert.equal(valid({ subject: "a".repeat(201) }), false);
  assert.equal(valid({ blocks: Array(41).fill(issue.blocks[1]) }), false);
  assert.equal(valid({ blocks: Array(15).fill(quote) }), false);
});
