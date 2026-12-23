import { describe, expect, it } from "vitest";
import defaults from "@/lib/site/defaults.json";
import { fillChromeDefaults, withRequiredFooterLinks } from "@/lib/site/fillDefaults";
import { validateChrome } from "@/lib/site/validate";

const hrefs = (links: Array<{ href: string }>) => links.map((link) => link.href);

describe("footer links shared by Studio and the site", () => {
  it("adds missing required pages to Company, keeping their order", () => {
    const columns = withRequiredFooterLinks([
      { heading: "Company", links: [{ label: "About", href: "/about" }, { label: "Blog", href: "/blog" }, { label: "Terms", href: "/terms" }] },
    ]);
    expect(hrefs(columns[0].links)).toEqual(["/contact", "/feedback", "/privacy", "/blog", "/terms"]);
  });

  it("drops links to the removed About page", () => {
    const columns = withRequiredFooterLinks([
      { heading: "Company", links: [{ label: "About", href: "/about/" }, { label: "Contact", href: "/contact" }, { label: "Feedback", href: "/feedback" }, { label: "Privacy", href: "/privacy" }, { label: "Terms", href: "/terms" }] },
    ]);
    expect(hrefs(columns[0].links)).not.toContain("/about/");
  });

  it("leaves columns alone when every required page is there", () => {
    const columns = defaults.chrome.footer.columns;
    expect(withRequiredFooterLinks(columns)).toBe(columns);
  });

  it("treats a link with a query or trailing slash as present", () => {
    const columns = withRequiredFooterLinks([
      { heading: "Help", links: [{ label: "Feedback", href: "/feedback/?from=footer" }] },
      { heading: "Company", links: [{ label: "About", href: "/about" }, { label: "Contact", href: "/contact" }, { label: "Privacy", href: "/privacy" }, { label: "Terms", href: "/terms" }] },
    ]);
    expect(columns.flatMap((c) => hrefs(c.links)).filter((h) => h.startsWith("/feedback"))).toHaveLength(1);
  });

  it("creates a Company column when there is none", () => {
    const columns = withRequiredFooterLinks([{ heading: "Explore", links: [{ label: "Map", href: "/map-search" }] }]);
    expect(columns.at(-1)?.heading).toBe("Company");
    expect(hrefs(columns.at(-1)!.links)).toContain("/feedback");
  });

  it("gives an old publish with a full Company column a document that still saves", () => {
    const old = structuredClone(defaults.chrome) as Record<string, unknown>;
    (old.footer as { columns: unknown }).columns = [
      {
        heading: "Company",
        links: ["/about", "/contact", "/privacy", "/terms", "/watched", "/compare", "/blog", "/site-map"].map((href) => ({ label: href.slice(1), href })),
      },
    ];
    const filled = fillChromeDefaults(old);
    expect(hrefs(filled.footer.columns[0].links)).toContain("/feedback");
    const errors = validateChrome(filled);
    expect(Object.keys(errors).filter((key) => key.startsWith("footer.columns"))).toEqual([]);
  });
});
