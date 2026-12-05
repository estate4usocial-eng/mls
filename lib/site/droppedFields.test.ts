import { describe, expect, it } from "vitest";
import { describeDropped, droppedChanges, droppedFields } from "@/lib/site/droppedFields";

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

  it("only reports dropped fields the editor changed", () => {
    const baseline = { hero: { title: "a", tryPrompts: ["x"] } };
    const saved = { hero: { title: "b" } };
    expect(droppedChanges({ hero: { title: "b", tryPrompts: ["x"] } }, saved, baseline)).toEqual([]);
    expect(droppedChanges({ hero: { title: "b", tryPrompts: ["y"] } }, saved, baseline)).toEqual([["hero", "tryPrompts"]]);
  });
});
