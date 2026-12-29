import test from "node:test";
import assert from "node:assert/strict";
import { parseInline, parseRichText, wrapSelection } from "../lib/richtext.ts";

test("bold and italic are recognised", () => {
  assert.deepEqual(parseInline("a **b** c *d* e"), [
    { text: "a " }, { text: "b", bold: true }, { text: " c " }, { text: "d", italic: true }, { text: " e" },
  ]);
});
test("stray asterisks stay as plain text", () => {
  assert.deepEqual(parseInline("2 * 3 = 6"), [{ text: "2 * 3 = 6" }]);
  assert.deepEqual(parseInline("**unfinished"), [{ text: "**unfinished" }]);
});
test("HTML is never interpreted — it is just text", () => {
  const spans = parseInline("<script>alert(1)</script> **<b>x</b>**");
  assert.equal(spans[0].text, "<script>alert(1)</script> ");
  assert.deepEqual(spans[1], { text: "<b>x</b>", bold: true });
});
test("paragraphs and line breaks", () => {
  const out = parseRichText("one\ntwo\n\n\nthree\r\n\r\nfour");
  assert.equal(out.length, 3);
  assert.equal(out[0].length, 2);
  assert.equal(out[1][0][0].text, "three");
});
test("empty input gives no paragraphs", () => {
  assert.deepEqual(parseRichText("  \n\n  "), []);
});
test("wrapSelection wraps and moves the selection", () => {
  assert.deepEqual(wrapSelection("hello world", 6, 11, "**"), { text: "hello **world**", start: 8, end: 13 });
});
