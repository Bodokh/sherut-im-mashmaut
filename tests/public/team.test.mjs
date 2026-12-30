import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import "../mentoring/server/typescript-loader.mjs";

const { getDictionary } = await import("../../i18n/dictionaries.ts");
const { teamPageGraph } = await import("../../lib/structured-data.ts");
const { teamMembers } = await import("../../lib/team.ts");

for (const locale of ["he", "en"]) {
  test(`${locale} shows the lecturers first and keeps Daniel and Eran last with their original profile links`, () => {
    const copy = getDictionary(locale).teamPage;
    const members = teamMembers(locale, copy);
    const speakers = members.filter(member => member.lecture);
    assert.deepEqual(members.slice(0, 4).map(m => m.id), speakers.map(m => m.id));
    assert.deepEqual(members.slice(-3).map(({ id, name }) => [id, name]), [
      ["team-member-4", copy.members[2].name],
      ["team-member-1", copy.daniel.name],
      ["team-member-5", copy.eran.name],
    ]);
  });

  test(`${locale} cards and search metadata agree on each person, image and public email`, () => {
    const dict = getDictionary(locale);
    const members = teamMembers(locale, dict.teamPage);
    const people = teamPageGraph(locale, dict)["@graph"].filter((node) => node["@type"] === "Person");
    assert.equal(members.length, 11);
    assert.equal(new Set(members.map(m => m.name)).size, 11);
    assert.equal(new Set(members.map(m => m.id)).size, 11);
    assert.equal(people.length, members.length);
    for (const member of members) {
      const person = people.find(p => p.url.endsWith(`#${member.id}`));
      assert.equal(person.name, member.name);
      assert.equal(person.jobTitle, member.role);
      assert.equal(person.email, member.email);
      if (member.email) assert.match(member.email, /^[^@]+@imashmaut\.co\.il$/);
      if (member.image) {
        assert.ok(existsSync(new URL(`../../public${member.image}`, import.meta.url)), member.image);
        assert.ok(person.image.endsWith(member.image));
      }
    }
    const leadEmails = members.filter(m => m.serviceLead).map(m => [m.name, m.email]);
    assert.deepEqual(Object.fromEntries(leadEmails), {
      [locale === "he" ? "אשד פנסטר" : "Eshed Fenster"]: "eshed@imashmaut.co.il",
      [locale === "he" ? "ערבה גוטליב" : "Arava Gottlieb"]: "aravalgot@imashmaut.co.il",
    });
    const speakers = members.filter(m => m.lecture);
    assert.equal(speakers.length, 4);
    assert.equal(new Set(speakers.map(m => m.image)).size, 4);
    for (const { lecture, image, name } of speakers) {
      assert.ok(image && lecture.title && lecture.summary.length && lecture.unique.length);
      assert.equal(name, lecture.name);
      assert.equal(lecture.goals.length, 7);
    }
    if (locale === "he") {
      assert.equal(members.find(m => m.name === "אשד פנסטר").role, "ראש תחום שירות צבאי");
      assert.equal(members.find(m => m.name === "ערבה גוטליב").role, "ראש תחום שירות לאומי");
    }
  });
}
