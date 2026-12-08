import { describe, expect, it } from "vitest";

import { formatDate, formatMonthLabel } from "./format";

describe("formatDate", () => {
  it("shows a timestamp as its Toronto day, whatever the viewer's time zone", () => {
    // 5:29 PM in Toronto on Sep 11 is already Sep 12 in India and in UTC.
    expect(formatDate("2026-09-11T21:29:19Z")).toBe("Sep 11, 2026");
    expect(formatDate("2026-12-07T12:00:00-05:00")).toBe("Dec 7, 2026");
  });

  it("shows a bare date as that calendar day", () => {
    expect(formatDate("2026-12-07")).toBe("Dec 7, 2026");
    expect(formatMonthLabel("2024-07")).toBe("Jul 2024");
  });
});
