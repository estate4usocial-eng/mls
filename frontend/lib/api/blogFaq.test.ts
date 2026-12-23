import { describe, expect, it } from "vitest";
import { mapFaqItems } from "./blog";

describe("mapFaqItems", () => {
  it("keeps complete console FAQ entries and trims them", () => {
    expect(
      mapFaqItems([
        { question: " Can I combine the FHSA and HBP? ", answer: " Yes. " },
        { question: "Half written", answer: "" },
        { answer: "No question" },
        null,
        "junk",
      ]),
    ).toEqual([{ question: "Can I combine the FHSA and HBP?", answer: "Yes." }]);
  });

  it("tolerates a missing or malformed field", () => {
    expect(mapFaqItems(undefined)).toEqual([]);
    expect(mapFaqItems({ question: "x" })).toEqual([]);
  });
});
