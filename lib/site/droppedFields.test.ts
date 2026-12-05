import { describe, expect, it } from "vitest";
import { describeDropped, droppedFields } from "@/lib/site/droppedFields";

describe("droppedFields", () => {
  const sent = {
    sections: [
      { id: "hero", visible: true, content: { title: "x" } },
      { id: "trendingCommunities", visible: true, content: { title: "T", cityOrder: ["Markham"] } },
    ],
  };

  it("finds fields the server did not keep", () => {
    const saved = {
      sections: [
        { id: "hero", visible: true, content: { title: "x" } },
        { id: "trendingCommunities", visible: true, content: { title: "T" } },
      ],
    };
    const dropped = droppedFields(sent, saved);
    expect(dropped).toEqual([["sections", "1", "content", "cityOrder"]]);
    expect(describeDropped(sent, dropped[0])).toBe("Trending communities: cityOrder");
  });

  it("ignores values the server changed but kept, and unset fields", () => {
    expect(droppedFields({ a: "x ", b: undefined }, { a: "x" })).toEqual([]);
  });
});
