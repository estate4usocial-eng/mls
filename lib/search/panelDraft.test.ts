import { describe, expect, it } from "vitest";
import {
  clearHiddenDraftFields,
  draftFromParams,
  draftToParamChanges,
  stageListingParams,
} from "@/lib/search/panelDraft";
import { DEFAULT_FILTER_SCHEMA } from "@/lib/search/filterSchema";

const schema = DEFAULT_FILTER_SCHEMA;
const apply = (url: string, edit: (d: ReturnType<typeof draftFromParams>) => void, search = false) => {
  const params = new URLSearchParams(url);
  const draft = draftFromParams(params);
  edit(draft);
  return stageListingParams(params, draftToParamChanges(draft, [], schema, null, search));
};

describe("filter panel draft", () => {
  it("reads storeys and unit floor, and old storey ranges", () => {
    expect(draftFromParams(new URLSearchParams("unit_floor=21-30,ph")).unitFloors).toBe("21-30,ph");
    expect(draftFromParams(new URLSearchParams("stories_min=2")).storeys).toBe("2,2.5,3+");
  });

  it("writes storeys for MLS, not the old range", () => {
    const next = apply("home_type=detached", (d) => (d.storeys = "1,split"));
    expect(next.get("storeys")).toBe("1,split");
    expect(next.get("stories_min")).toBeNull();
  });

  it("drops unit floor when condo is unpicked", () => {
    const draft = draftFromParams(new URLSearchParams("home_type=condo&unit_floor=31%2B"));
    const cleared = clearHiddenDraftFields({ ...draft, homeTypes: ["detached"] }, schema, "sale");
    expect(cleared.unitFloors).toBe("");
    const next = apply("home_type=condo&unit_floor=31%2B", (d) => (d.homeTypes = ["detached"]));
    expect(next.get("unit_floor")).toBeNull();
  });

  it("keeps a type filter while its type is still picked", () => {
    const next = apply("home_type=condo&home_type=detached&unit_floor=31%2B", () => {});
    expect(next.get("unit_floor")).toBe("31+");
  });

  it("leaves search alone unless the panel shows it", () => {
    expect(apply("search=king", (d) => (d.search = "queen")).get("search")).toBe("king");
    expect(apply("search=king", (d) => (d.search = "queen"), true).get("search")).toBe("queen");
  });

  it("moves a postal code typed as search into the postal filter", () => {
    const next = apply("", (d) => (d.search = "L7A 3K9"), true);
    expect(next.get("search")).toBeNull();
    expect(next.get("postal_code")).toContain("L7A");
  });
});

describe("new home types", () => {
  it("keeps multiplex, land and commercial in the URL", () => {
    const next = apply("home_type=multiplex&home_type=land&units=2", () => {});
    expect(next.getAll("home_type")).toEqual(["multiplex", "land"]);
    expect(next.get("units")).toBe("2");
    expect(draftFromParams(new URLSearchParams("home_type=commercial")).homeTypes).toEqual([
      "commercial",
    ]);
  });

  it("drops lot size when land is unpicked", () => {
    const next = apply("home_type=land&lot_acres=1-5", (d) => (d.homeTypes = ["detached"]));
    expect(next.get("lot_acres")).toBeNull();
  });
});
