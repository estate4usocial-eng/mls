import { describe, expect, it } from "vitest";
import { csvFallbackName, filenameFromDisposition, safeFilename } from "@/lib/studio/csv";

describe("filenameFromDisposition", () => {
  it("prefers the RFC 5987 name", () => {
    expect(
      filenameFromDisposition(`attachment; filename="plain.csv"; filename*=UTF-8''enqu%C3%AAtes%202026.csv`, "fallback.csv"),
    ).toBe("enquêtes 2026.csv");
  });

  it("reads quoted and bare names", () => {
    expect(filenameFromDisposition('attachment; filename="homeatlas-enquiries-2026-12-24.csv"', "x.csv")).toBe(
      "homeatlas-enquiries-2026-12-24.csv",
    );
    expect(filenameFromDisposition("attachment; filename=subscribers.csv", "x.csv")).toBe("subscribers.csv");
    expect(filenameFromDisposition('attachment; filename="say \\"hi\\".csv"', "x.csv")).toBe("say -hi-.csv");
  });

  it("falls back when there is no usable name", () => {
    expect(filenameFromDisposition(null, "x.csv")).toBe("x.csv");
    expect(filenameFromDisposition("attachment", "x.csv")).toBe("x.csv");
    expect(filenameFromDisposition('attachment; filename=""', "x.csv")).toBe("x.csv");
  });

  it("survives a malformed escape", () => {
    expect(filenameFromDisposition(`attachment; filename*=UTF-8''bad%E0%A4%A.csv; filename="ok.csv"`, "x.csv")).toBe("ok.csv");
  });

  it("strips path parts and reserved characters", () => {
    expect(filenameFromDisposition('attachment; filename="../../etc/passwd"', "x.csv")).toBe("passwd");
    expect(filenameFromDisposition(`attachment; filename*=UTF-8''..%2F..%2Fevil%3A.csv`, "x.csv")).toBe("evil-.csv");
  });
});

describe("safeFilename", () => {
  it("cleans names and keeps a fallback for empty ones", () => {
    expect(safeFilename("  report<1>.csv ", "f.csv")).toBe("report-1-.csv");
    expect(safeFilename("...", "f.csv")).toBe("f.csv");
    expect(safeFilename("a".repeat(200), "f.csv")).toHaveLength(120);
  });
});

describe("csvFallbackName", () => {
  it("names the file after the subject and the local date", () => {
    expect(csvFallbackName("Enquiries", new Date(2026, 11, 24, 9, 30))).toBe("homeatlas-enquiries-2026-12-24.csv");
    expect(csvFallbackName("Audit log!", new Date(2026, 0, 5))).toBe("homeatlas-audit-log-2026-01-05.csv");
    expect(csvFallbackName("  ", new Date(2026, 0, 5))).toBe("homeatlas-export-2026-01-05.csv");
  });
});
