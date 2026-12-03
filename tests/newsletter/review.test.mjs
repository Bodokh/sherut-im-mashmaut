import assert from "node:assert/strict";
import test from "node:test";
import "../mentoring/server/typescript-loader.mjs";
const { reviewEmail } = await import("../../lib/newsletter/review.ts");

test("review uses test mail, disables navigation and defers all external media", () => {
  const review = reviewEmail({
    subject: "Preview", preheader: "Hello", language: "en",
    blocks: [
      { type: "gallery", image: 1, alt: "Local", image2: "https://cdn.example.org/photo?a=1&b=2", alt2: "Remote" },
      { type: "text", title: "Test", body: "Read this", action: "Open", url: "https://example.org" },
    ],
  });
  assert.deepEqual(review.remoteHosts, ["cdn.example.org"]);
  assert.ok(review.html.includes('src="/images/gallery/01.webp"'));
  assert.ok(review.html.includes('src="/images/logo-mark.png"'));
  assert.ok(review.html.includes('data-remote="https://cdn.example.org/photo?a=1&amp;b=2"'));
  assert.doesNotMatch(review.html, /\shref=|\ssrc="https?:|<script/);
  assert.match(review.html, /Test email/);
  assert.ok(review.text.includes("https://example.org"));
});

test("custom sections keep their formatting while review defers remote images and disables links", () => {
  const review = reviewEmail({
    subject: "HTML", preheader: "", language: "he",
    blocks: [{ type: "html", html: `<table role="presentation"><tr><td style="padding:10px"><a title="Read" href='https://example.org/article'>Read</a><img alt='Sky' width="50" src="https://cdn.example.org/sky?a=1&amp;b=2"></td></tr></table>` }],
  });
  assert.deepEqual(review.remoteHosts, ["cdn.example.org"]);
  assert.match(review.html, /<td style="padding:10px">/);
  assert.match(review.html, /<img data-remote="https:\/\/cdn.example.org\/sky\?a=1&amp;b=2"/);
  assert.doesNotMatch(review.html, /\shref=|\ssrc="https?:/);
  assert.match(review.text, /Read \(https:\/\/example.org\/article\)/);
});
