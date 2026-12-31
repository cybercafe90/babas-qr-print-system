export function parsePageSelection(value: unknown, pageCount: number): number[] {
  if (!Number.isInteger(pageCount) || pageCount < 1 || pageCount > 500) {
    throw new Error("Document page count is outside the supported range.");
  }

  const input = typeof value === "string" ? value.trim().toLowerCase() : "all";
  if (!input || input === "all") {
    return Array.from({ length: pageCount }, (_, index) => index + 1);
  }

  if (input.length > 160) throw new Error("Page selection is too long.");
  const parts = input.split(",");
  if (parts.length > 100) throw new Error("Use no more than 100 page or range entries.");

  const selected: number[] = [];
  const seen = new Set<number>();
  for (const rawPart of parts) {
    const part = rawPart.trim();
    if (!/^\\d+(?:-\\d+)?$/.test(part)) {
      throw new Error("Use 'all' or page numbers such as 1-3,5.");
    }

    const [startText, endText = startText] = part.split("-");
    const start = Number(startText);
    const end = Number(endText);
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 1 || end < start) {
      throw new Error("Page ranges must use positive page numbers in ascending order.");
    }
    if (end > pageCount) {
      throw new Error(`Page ${end} is outside this document, which has ${pageCount} pages.`);
    }

    for (let page = start; page <= end; page += 1) {
      if (seen.has(page)) throw new Error("Page ranges must not contain duplicate or overlapping pages.");
      seen.add(page);
      selected.push(page);
    }
  }

  if (!selected.length) throw new Error("Select at least one page to print.");
  return selected;
}
