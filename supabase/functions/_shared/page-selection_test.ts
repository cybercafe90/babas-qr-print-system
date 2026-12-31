import { assertEquals, assertThrows } from "jsr:@std/assert";
import { parsePageSelection } from "./page-selection.ts";

Deno.test("all selects every page in document order", () => {
  assertEquals(parsePageSelection("all", 4), [1, 2, 3, 4]);
  assertEquals(parsePageSelection("", 2), [1, 2]);
});

Deno.test("ranges and individual pages are expanded in requested order", () => {
  assertEquals(parsePageSelection("1-3,5,7-8", 8), [1, 2, 3, 5, 7, 8]);
  assertEquals(parsePageSelection("5,1-2", 5), [5, 1, 2]);
});

Deno.test("rejects malformed, duplicate, reversed and out-of-range pages", () => {
  assertThrows(() => parsePageSelection("1,,3", 4));
  assertThrows(() => parsePageSelection("1-3,3-4", 4));
  assertThrows(() => parsePageSelection("4-2", 4));
  assertThrows(() => parsePageSelection("1-6", 5));
  assertThrows(() => parsePageSelection("0", 5));
});

Deno.test("rejects invalid document counts and excessive selection strings", () => {
  assertThrows(() => parsePageSelection("all", 0));
  assertThrows(() => parsePageSelection("all", 501));
  assertThrows(() => parsePageSelection("1,".repeat(101) + "1", 500));
});
