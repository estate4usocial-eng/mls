import Link from "next/link";
import { CookieSettingsButton } from "@/components/consent/CookieSettingsButton";
import { FooterBannerCta } from "@/components/layout/FooterBannerCta";
import { Logo } from "@/components/layout/Logo";
import { SocialIcon } from "@/components/layout/SocialIcon";
import { Eyebrow } from "@/components/ui/Badge";
import { resolveCompanyContact, resolveSocials } from "@/lib/content/company";
import { resolveSocialIcon, socialLabel } from "@/lib/content/socialIcons";
import { fillChromeDefaults, withRequiredFooterLinks } from "@/lib/site/fillDefaults";
import type { ChromeDocument } from "@/lib/site/types";

/** What the footer shows when nothing is published: the shipped Studio defaults. */
const DEFAULT_FOOTER = fillChromeDefaults(null).footer;

export function Footer({
  footer,
  contact,
}: {
  footer?: ChromeDocument["footer"];
  contact?: ChromeDocument["contact"];
}) {
  const agent = resolveCompanyContact(contact);
  // Same columns the Studio footer editor shows: the published ones (or the
  // shipped defaults), plus the pages every footer links to.
  const columns = withRequiredFooterLinks(
    footer?.columns?.length ? footer.columns : DEFAULT_FOOTER.columns,
  );
  const socials = resolveSocials(footer?.socials).map((item) => ({
    label: socialLabel(item),
    href: item.href,
    icon: resolveSocialIcon(item),
  }));
  return (
    <footer className="bg-ink text-white">
      <div className="border-b border-white/10 py-10 sm:py-14 lg:py-16">
        <div className="container-page flex flex-col items-start justify-between gap-5 sm:flex-row sm:items-center sm:gap-6">
          <div className="min-w-0 flex-1">
            <Eyebrow>{footer?.bannerEyebrow || DEFAULT_FOOTER.bannerEyebrow}</Eyebrow>
            <h2 className="mt-2 text-h1 text-white">
              {footer?.bannerHeading || DEFAULT_FOOTER.bannerHeading}
            </h2>
          </div>
          <FooterBannerCta label={footer?.bannerLabel || DEFAULT_FOOTER.bannerLabel} />
        </div>
      </div>

      <div className="container-page py-10 sm:py-12 lg:py-14">
        {/*
          Mobile: brand full-width, then link columns in a 2×2 so the footer
          doesn’t become a long single stack. Desktop: brand + four columns.
        */}
        <div className="grid grid-cols-2 gap-x-6 gap-y-8 sm:gap-x-8 sm:gap-y-10 lg:grid-cols-[minmax(0,2fr)_repeat(4,minmax(0,1fr))] lg:gap-10">
          <div className="col-span-2 lg:col-span-1">
            <Logo tone="dark" />
            <p className="mt-3 max-w-[280px] text-small leading-relaxed text-white/50 sm:mt-4">
              {footer?.blurb || DEFAULT_FOOTER.blurb}
            </p>
            {/* Agent and brokerage of record, edited under Studio → Socials and contact. */}
            <address className="mt-5 max-w-[320px] border-l-2 border-gold/60 pl-3.5 text-small not-italic leading-relaxed text-white/60 sm:mt-6">
              <p className="font-semibold text-white">
                {agent.name}
                {agent.title ? (
                  <span className="font-normal text-white/50">
                    , {agent.title}
                  </span>
                ) : null}
              </p>
              {agent.email ? (
                <a
                  href={`mailto:${agent.email}`}
                  className="break-all transition-colors hover:text-gold"
                >
                  {agent.email}
                </a>
              ) : null}
              {agent.brokerageLogoUrl ? (
                // Uploaded from Studio to any https host, so a plain img rather than next/image.
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={agent.brokerageLogoUrl}
                  alt={agent.brokerageLogoAlt}
                  width={480}
                  height={412}
                  loading="lazy"
                  decoding="async"
                  className="mt-4 h-10 w-auto max-w-[200px] object-contain object-left"
                />
              ) : null}
              {agent.brokerage ? (
                <p className="mt-2 text-caption font-semibold uppercase tracking-[0.06em] text-white/80">
                  {agent.brokerage}
                </p>
              ) : null}
              {agent.address ? (
                agent.mapUrl ? (
                  <a
                    href={agent.mapUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block transition-colors hover:text-gold"
                  >
                    {agent.address}
                  </a>
                ) : (
                  <p>{agent.address}</p>
                )
              ) : null}
            </address>
            <ul className="mt-5 flex flex-wrap gap-2.5 sm:mt-6">
              {socials.map((social, index) => (
                <li key={`${social.href}-${index}`}>
                  <a
                    href={social.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`HomeAtlas on ${social.label}`}
                    title={social.label}
                    className="group flex h-9 w-9 items-center justify-center rounded-full border border-white/20 text-white/50 transition-colors hover:border-gold hover:text-gold"
                  >
                    <SocialIcon
                      icon={social.icon}
                      className={social.icon.kind === "image" ? "opacity-50 transition-opacity group-hover:opacity-100" : undefined}
                    />
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {columns.map((column) => (
            <nav
              key={column.heading}
              aria-label={column.heading}
              className="min-w-0"
            >
              <h3 className="text-small font-semibold text-white">
                {column.heading}
              </h3>
              <ul className="mt-3 space-y-2 sm:mt-4 sm:space-y-2.5">
                {column.links.map((link) => (
                  <li key={link.label}>
                    <Link
                      href={link.href}
                      className="text-small text-white/50 transition-colors hover:text-gold"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
      </div>

      <div className="border-t border-white/10 py-5 sm:py-6">
        <div className="container-page flex flex-col gap-3 text-caption text-white/40 sm:flex-row sm:items-start sm:justify-between">
          <p className="shrink-0">
            © {new Date().getFullYear()} HomeAtlas. All rights reserved.{" "}
            <Link href="/cookies" className="hover:text-gold">
              Cookies
            </Link>{" "}
            <CookieSettingsButton className="ml-2 hover:text-gold" />
          </p>
          <p className="max-w-2xl sm:text-right">
            MLS®, REALTOR® and associated logos are trademarks of The Canadian
            Real Estate Association. Listing data is provided for
            consumers&rsquo; personal, non-commercial use.
          </p>
        </div>
      </div>
    </footer>
  );
}
