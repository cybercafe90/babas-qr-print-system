import { parsePageSelection } from "./page-selection.ts";

function assertEqual(actual: number[], expected: number[]) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`Expected ${JSON.stringify(expected)}, received ${JSON.stringify(actual)}`);
  }
}

function assertThrows(run: () => unknown) {
  let threw = false;
  try { run(); } catch { threw = true; }
  if (!threw) throw new Error("Expected the page selection to be rejected.");
}

Deno.test("all selects every page in document order", () => {
  assertEqual(parsePageSelection("all", 4), [1, 2, 3, 4]);
  assertEqual(parsePageSelection("", 2), [1, 2]);
});

Deno.test("ranges and individual pages are expanded in requested order", () => {
  assertEqual(parsePageSelection("1-3,5,7-8", 8), [1, 2, 3, 5, 7, 8]);
  assertEqual(parsePageSelection("5,1-2", 5), [5, 1, 2]);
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
