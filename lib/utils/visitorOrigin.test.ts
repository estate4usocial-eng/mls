import { describe, expect, it } from "vitest";
import { visitorOrigin } from "./visitorOrigin";

const from = (url: string, headers: Record<string, string> = {}) => visitorOrigin(new Request(url, { headers }));

describe("visitorOrigin", () => {
  it("uses the visitor's address, never the one the server listens on", () => {
    expect(
      from("https://0.0.0.0:8080/schools/1/homes", { host: "homeatlas.ca", "x-forwarded-proto": "https" }),
    ).toBe("https://homeatlas.ca");
  });

  it("works locally and without headers", () => {
    expect(from("http://localhost:3000/schools/1/homes", { host: "localhost:3000" })).toBe("http://localhost:3000");
    expect(from("http://localhost:3000/schools/1/homes")).toBe("http://localhost:3000");
  });
});
