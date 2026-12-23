import { describe, expect, it } from "vitest";
import defaults from "@/lib/site/defaults.json";
import { validateChrome, validateHomepage, validateSeo } from "@/lib/site/validate";
import type { HomepageDocument } from "@/lib/site/types";

describe("site editor limits", () => {
  it("accepts the seeded site copy", () => {
    expect(validateHomepage(defaults.homepage as HomepageDocument)).toEqual({});
    expect(validateChrome(defaults.chrome)).toEqual({});
    expect(validateSeo(defaults.seo)).toEqual({});
  });

  it("rejects a javascript footer link", () => {
    const errors = validateChrome({
      announcement: { items: [{ text: "Hello", label: "", href: "" }] },
      nav: { links: [{ label: "Buy", href: "javascript:alert(1)" }, { label: "Rent", href: "/listings" }], ctaLabel: "Eval", ctaHref: "/home-evaluation" },
      footer: {
        bannerEyebrow: "Still looking?",
        bannerHeading: "Find a home.",
        bannerLabel: "Browse",
        bannerHref: "/listings",
        blurb: "A short blurb.",
        socials: [],
        columns: [{ heading: "Explore", links: [{ label: "Buy", href: "/listings" }] }],
      },
      contact: { whatsapp: "14168214200" },
    });
    expect(errors["nav.links.0.href"]).toBeTruthy();
  });

  it("accepts precon and assignment hero intents, rejects unknown ones", () => {
    const withIntents = (intents: { value: string; label: string }[]) => {
      const doc = structuredClone(defaults.homepage) as unknown as HomepageDocument;
      const hero = (doc.sections as unknown as { id: string; content: Record<string, unknown> }[])
        .find((section) => section.id === "hero");
      if (!hero) throw new Error("seeded homepage has no hero");
      hero.content.intents = intents;
      return Object.entries(validateHomepage(doc)).filter(([key]) => key.includes(".intents"));
    };
    expect(
      withIntents([
        { value: "buy", label: "For Sale" },
        { value: "rent", label: "Rent" },
        { value: "sold", label: "Sold" },
        { value: "precon", label: "Preconstruction" },
        { value: "assignment", label: "Assignments" },
      ]),
    ).toEqual([]);
    expect(withIntents([{ value: "lease", label: "Lease" }])).not.toEqual([]);
  });

  it("rejects a share image without alt text", () => {
    const errors = validateSeo({
      title: "HomeAtlas",
      description: "Search the GTA.",
      shareImageUrl: "https://res.cloudinary.com/demo/image/upload/hero.jpg",
      shareImageAlt: "",
    });
    expect(errors.shareImageAlt).toBeTruthy();
  });
});

describe("validateChrome testimonials", () => {
  const withReviews = (items: unknown[]) => ({
    ...structuredClone(defaults.chrome),
    testimonials: { eyebrow: "Client stories", heading: "What our sellers say", items },
  });

  it("accepts no block, an empty list, and a complete review", () => {
    const { testimonials: _omit, ...older } = structuredClone(defaults.chrome);
    expect(validateChrome(older)).toEqual({});
    expect(validateChrome(withReviews([]))).toEqual({});
    expect(
      validateChrome(
        withReviews([{ quote: "Great advice.", name: "A. Client", detail: "", source: "", rating: 5, photoUrl: "" }]),
      ),
    ).toEqual({});
  });

  it("flags a missing quote or name, a bad rating, an unsafe photo and too many reviews", () => {
    const errors = validateChrome(
      withReviews([{ quote: "", name: "", rating: 6, photoUrl: "javascript:alert(1)" }]),
    );
    for (const field of ["quote", "name", "rating", "photoUrl"]) {
      expect(errors[`testimonials.items.0.${field}`]).toBeTruthy();
    }
    const many = Array.from({ length: 13 }, () => ({ quote: "Q", name: "N", rating: 5, photoUrl: "" }));
    expect(validateChrome(withReviews(many))["testimonials.items"]).toBeTruthy();
  });
});

describe("validateChrome custom socials", () => {
  const withSocials = (socials: unknown[]) => ({
    ...defaults.chrome,
    footer: { ...defaults.chrome.footer, socials: [...defaults.chrome.footer.socials, ...socials] },
  });
  const base = defaults.chrome.footer.socials.length;

  it("accepts a named custom profile", () => {
    expect(
      validateChrome(withSocials([{ network: "custom", label: "TikTok", href: "https://www.tiktok.com/@agent" }])),
    ).toEqual({});
  });

  it("needs a name and an https link", () => {
    const errors = validateChrome(withSocials([{ network: "custom", label: "", href: "http://example.com" }]));
    expect(errors[`footer.socials.${base}.label`]).toBeTruthy();
    expect(errors[`footer.socials.${base}.href`]).toBeTruthy();
  });

  it("allows at most ten custom profiles", () => {
    const many = Array.from({ length: 11 }, (_, i) => ({
      network: "custom",
      label: `Site ${i}`,
      href: `https://example.com/${i}`,
    }));
    expect(validateChrome(withSocials(many))["footer.socials"]).toBeTruthy();
  });
});

describe("validateChrome custom social icons", () => {
  const withIcon = (icon: string) => ({
    ...defaults.chrome,
    footer: {
      ...defaults.chrome.footer,
      socials: [
        ...defaults.chrome.footer.socials,
        { network: "custom", label: "TikTok", href: "https://www.tiktok.com/@a", icon },
      ],
    },
  });
  const index = defaults.chrome.footer.socials.length;

  it("accepts a built-in icon key or an uploaded https image", () => {
    expect(validateChrome(withIcon("tiktok"))).toEqual({});
    expect(validateChrome(withIcon("https://cdn.example.com/icon.png"))).toEqual({});
  });

  it("rejects anything else", () => {
    expect(validateChrome(withIcon("javascript:alert(1)"))[`footer.socials.${index}.icon`]).toBeTruthy();
  });
});
