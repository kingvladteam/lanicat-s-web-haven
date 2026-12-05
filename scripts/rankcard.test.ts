import assert from "node:assert/strict";
import test from "node:test";
import { safeText, shortenText, firstGrapheme } from "../supabase/functions/rankcard/text";

test("Zalgo combining marks are bounded without removing decorative base characters", () => {
  const input = "𝕍" + "\u0301".repeat(100);
  const result = safeText(input, "fallback", 32);
  assert.equal([...result.matchAll(/\p{M}/gu)].length, 3);
  assert.ok(result.startsWith("𝕍"));
});

test("Unicode truncation preserves complete surrogate pairs and emoji sequences", () => {
  const result = safeText("👩‍💻".repeat(40), "fallback", 32);
  assert.equal([...new Intl.Segmenter("uk", { granularity: "grapheme" }).segment(result)].length, 32);
  assert.equal(firstGrapheme(result), "👩‍💻");
  assert.equal(shortenText(result, 3), "👩‍💻👩‍💻…");
});

test("canonically equivalent Cyrillic input normalizes to NFC", () => {
  assert.equal(safeText("і\u0308", "fallback", 32), "ї");
});

test("the reported nickname keeps its crowns, currency symbols and decorative letters", () => {
  const nickname = "♛ ₭ł₦₲VⱠ₳Đ ♛";
  assert.equal(safeText(nickname, "kingvlad", 32), nickname);
  assert.equal(shortenText(nickname, 18), nickname);
});

const endpoint = process.env.RANKCARD_TEST_URL;
const cases = [
  ["English username", "kingvlad", "kingvlad", "3"],
  ["Ukrainian name", "kingvlad", "Владислав Їжак", "3"],
  ["spaces", "vlad", "Vlad Rudyka", "3"],
  ["Zalgo", "vlad", "В" + "\u0301\u0308\u0327".repeat(50), "3"],
  ["long decorative name", "𝕍𝕝𝕒𝕕".repeat(20), "𝕍𝕝𝕒𝕕".repeat(20), "3"],
  ["unranked", "vlad", "Владислав", "0"],
  ["all parameters", "kingvlad", "Владислав", "12"],
  ["reported nickname", "kingvlad", "♛ ₭ł₦₲VⱠ₳Đ ♛", "12"],
  ["reported nickname in all text fields", "♛ ₭ł₦₲VⱠ₳Đ ♛", "♛ ₭ł₦₲VⱠ₳Đ ♛", "12"],
] as const;

for (const [name, username, displayname, rank] of cases) {
  test(`deployed PNG is 1200×420: ${name}`, { skip: !endpoint }, async () => {
    assert.ok(endpoint);
    const url = new URL(endpoint);
    url.search = new URLSearchParams({ username, displayname, rank, userid: "692655495999389706", level: "42", xp: "50000", currentxp: "750", nextxp: "1000", server: name === "reported nickname in all text fields" ? displayname : "Українська спільнота", ...(name === "all parameters" ? { avatar: "https://cdn.discordapp.com/embed/avatars/0.png" } : {}) }).toString();
    const response = await fetch(url, { signal: AbortSignal.timeout(60000) });
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type") ?? "", /^image\/png/);
    const png = Buffer.from(await response.arrayBuffer());
    assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
    assert.equal(png.readUInt32BE(16), 1200);
    assert.equal(png.readUInt32BE(20), 420);
  });
}