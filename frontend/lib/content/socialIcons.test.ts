import { describe, expect, it } from "vitest";
import { BRAND_ICON_PATHS, resolveSocialIcon, socialLabel } from "@/lib/content/socialIcons";

describe("resolveSocialIcon", () => {
  it("uses an uploaded image first", () => {
    expect(
      resolveSocialIcon({ network: "custom", href: "https://tiktok.com/@a", icon: "https://cdn.example.com/i.png" }),
    ).toEqual({ kind: "image", url: "https://cdn.example.com/i.png" });
  });

  it("uses the picked icon over the link", () => {
    expect(resolveSocialIcon({ network: "custom", href: "https://tiktok.com/@a", icon: "website" })).toEqual({
      kind: "generic",
      key: "website",
    });
  });

  it("picks the brand from the link when set to Auto", () => {
    expect(resolveSocialIcon({ network: "custom", href: "https://www.tiktok.com/@agent" })).toEqual({
      kind: "brand",
      path: BRAND_ICON_PATHS.tiktok,
    });
    expect(resolveSocialIcon({ network: "custom", href: "https://wa.me/14165550000" })).toEqual({
      kind: "brand",
      path: BRAND_ICON_PATHS.whatsapp,
    });
  });

  it("keeps the built-in networks and falls back to a link icon", () => {
    expect(resolveSocialIcon({ network: "facebook", href: "https://facebook.com/a" })).toEqual({
      kind: "brand",
      path: BRAND_ICON_PATHS.facebook,
    });
    expect(resolveSocialIcon({ network: "custom", href: "https://blog.example.com" })).toEqual({
      kind: "generic",
      key: "link",
    });
  });
});

describe("socialLabel", () => {
  it("prefers the custom name, then the brand", () => {
    expect(socialLabel({ network: "custom", href: "https://x.com/a", label: "Our X" })).toBe("Our X");
    expect(socialLabel({ network: "custom", href: "https://x.com/a", label: "" })).toBe("X");
    expect(socialLabel({ network: "youtube", href: "https://youtube.com/@a" })).toBe("YouTube");
  });
});
