"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Eraser, ExternalLink, Eye, Mail, MapPin, Phone, Plus, Trash2, Upload } from "lucide-react";
import { StudioSegment, segmentItem } from "@/components/studio/chrome";
import { StudioButton } from "@/components/studio/StudioButton";
import { StudioFormSection } from "@/components/studio/StudioFormSection";
import {
  Card,
  CardSection,
  Eyebrow,
  FieldGrid,
  NumberBadge,
  SectionNav,
  StatusBadge,
  type SectionNavItem,
} from "@/components/studio/ui";
import { DocumentEditor } from "@/components/studio/site/DocumentEditor";
import { ImageControl, TextControl } from "@/components/studio/site/fields";
import { SocialIcon } from "@/components/layout/SocialIcon";
import { isIconImageUrl, resolveSocialIcon, SOCIAL_ICON_OPTIONS } from "@/lib/content/socialIcons";
import { isLibraryIcon } from "@/lib/icons/library";
import { IconPicker } from "@/components/studio/ui/IconPicker";
import { TreeForm } from "@/components/studio/site/TreeForm";
import { COMPANY_CONTACT, COMPANY_SOCIALS, isGenericSocialHome } from "@/lib/content/company";
import { MAX_CUSTOM_SOCIALS, type ChromeDocument, type SeoDocument } from "@/lib/site/types";
import { validateChrome, validateSeo, type FieldErrors } from "@/lib/site/validate";
import { cn } from "@/lib/utils/cn";

export function HeaderEditor() {
  return (
    <DocumentEditor
      siteKey="chrome"
      title="Header and contact"
      lede="The bar at the top, the menu, the evaluation button, and the WhatsApp number. Menu links should stay on this site."
      validate={validateChrome}
      previewOf={(draft) => ({ kind: "header", document: draft })}
    >
      {(draft, update, errors) => {
        const chrome = draft as ChromeDocument;
        return (
          <NumberedLayout
            sections={[
              { id: "header-announcement", label: "Announcement bar" },
              { id: "header-menu", label: "Menu" },
              { id: "header-whatsapp", label: "WhatsApp number" },
            ]}
          >
            <EditorCard id="header-announcement" number={1} title="Announcement bar" lede="Short lines that scroll across the top of every page.">
              <TreeForm value={chrome.announcement} path="announcement" errors={errors} onChange={(announcement) => update({ ...chrome, announcement })} />
            </EditorCard>
            <EditorCard id="header-menu" number={2} title="Menu" lede="The links in the header, plus the button on the right.">
              <TreeForm value={chrome.nav} path="nav" errors={errors} onChange={(nav) => update({ ...chrome, nav })} />
            </EditorCard>
            <EditorCard
              id="header-whatsapp"
              number={3}
              title="WhatsApp number"
              lede="Used by every WhatsApp button after you publish. You can also edit this under Socials and contact."
            >
              <TreeForm
                value={{ whatsapp: chrome.contact?.whatsapp ?? "" }}
                path="contact"
                errors={errors}
                onChange={(contact) =>
                  update({
                    ...chrome,
                    contact: { ...chrome.contact, whatsapp: (contact as { whatsapp: string }).whatsapp },
                  })
                }
              />
            </EditorCard>
          </NumberedLayout>
        );
      }}
    </DocumentEditor>
  );
}

export function FooterEditor() {
  return (
    <DocumentEditor
      siteKey="chrome"
      title="Footer"
      lede="The banner, the short description, and the link columns. Social profiles and the agent, email, brokerage and address block are edited under Socials and contact. You can use up to four columns. The MLS trademark sentence under the footer cannot be edited."
      validate={validateChrome}
      previewOf={(draft) => ({ kind: "footer", document: draft })}
    >
      {(draft, update, errors) => {
        const chrome = draft as ChromeDocument;
        const { socials, ...footerRest } = chrome.footer;
        const rest = footerRest as Record<string, unknown>;
        // Split the footer into themed cards. Each card edits a slice of the same
        // object under the same "footer" path, so values and errors are unchanged.
        // bannerHref is kept in stored chrome for older publishes but is unused —
        // the banner button always opens the enquiry form.
        const hiddenKeys = new Set(["bannerHref"]);
        const groups = FOOTER_GROUPS.map((group) => ({
          ...group,
          keys: group.keys.filter((key) => key in rest && !hiddenKeys.has(key)),
        }));
        const grouped = new Set(FOOTER_GROUPS.flatMap((group) => group.keys));
        const otherKeys = Object.keys(rest).filter(
          (key) => !grouped.has(key) && !hiddenKeys.has(key),
        );
        const cards = [...groups, { id: "footer-other", label: "More footer text", lede: "Other links and text shown in the footer.", keys: otherKeys }].filter(
          (group) => group.keys.length > 0,
        );
        const writeSlice = (slice: unknown) =>
          update({
            ...chrome,
            footer: { ...footerRest, ...(slice as Partial<typeof footerRest>), socials },
          });
        return (
          <NumberedLayout sections={cards.map(({ id, label }) => ({ id, label }))}>
            {cards.map((group, index) => (
              <EditorCard key={group.id} id={group.id} number={index + 1} title={group.label} lede={group.lede}>
                <TreeForm
                  value={Object.fromEntries(group.keys.map((key) => [key, rest[key]]))}
                  path="footer"
                  errors={errors}
                  onChange={writeSlice}
                />
              </EditorCard>
            ))}
          </NumberedLayout>
        );
      }}
    </DocumentEditor>
  );
}

const FOOTER_GROUPS: Array<{ id: string; label: string; lede: string; keys: string[] }> = [
  {
    id: "footer-banner",
    label: "Banner",
    lede: "The call-to-action strip at the top of the footer. The button opens the buyer enquiry form.",
    keys: ["bannerEyebrow", "bannerHeading", "bannerLabel"],
  },
  { id: "footer-about", label: "About", lede: "The short description under the logo.", keys: ["blurb"] },
  {
    id: "footer-newsletter",
    label: "Newsletter",
    lede: "Heading and description for the newsletter sign-up.",
    keys: ["newsletterTitle", "newsletterDescription"],
  },
  {
    id: "footer-links",
    label: "Link columns",
    lede: "Up to four columns of up to ten links. About, Contact, Feedback, Privacy and Terms are always in the footer: if one is missing, it is added to the Company column.",
    keys: ["columns"],
  },
];

type SocialNetwork = "facebook" | "instagram" | "youtube";

/** Built-in rows. Anything else (X, LinkedIn, TikTok...) is an "Other social link". */
const SOCIAL_NETWORKS: SocialNetwork[] = ["facebook", "instagram", "youtube"];

/** Networks that used to be built-in rows; a saved link moves to Other social links. */
const RETIRED_NETWORKS: Array<{ network: string; label: string }> = [
  { network: "x", label: "X" },
  { network: "linkedin", label: "LinkedIn" },
];

type CustomSocial = { label: string; href: string; icon: string };

type CompanyView = {
  facebook: string;
  instagram: string;
  youtube: string;
  /** Any other networks (TikTok, Pinterest, a WhatsApp channel...), in order. */
  custom: CustomSocial[];
  whatsapp: string;
  name: string;
  title: string;
  email: string;
  brokerage: string;
  brokerageLogoUrl: string;
  brokerageLogoAlt: string;
  phones: Array<{ label: string; display: string }>;
  address: string;
  mapUrl: string;
  hours: Array<{ days: string; hours: string }>;
};

function profileHref(socials: ChromeDocument["footer"]["socials"] | undefined, network: SocialNetwork) {
  const row = socials?.find((item) => item.network === network);
  const fallback = COMPANY_SOCIALS.find((item) => item.network === network)?.href ?? "";
  if (!row) return fallback;
  if (!row.href.trim() || isGenericSocialHome(row.href)) return row.href.trim() ? fallback : "";
  return row.href;
}

function viewFromChrome(chrome: ChromeDocument): CompanyView {
  const contact = chrome.contact;
  const phones = Array.isArray(contact?.phones)
    ? contact.phones.slice(0, 2).map((phone) => ({ label: phone.label || "", display: phone.display || "" }))
    : COMPANY_CONTACT.phones.map(({ label, display }) => ({ label, display }));
  while (phones.length < 2) phones.push({ label: "", display: "" });
  const hours = Array.isArray(contact?.hours)
    ? contact.hours.slice(0, 4).map((row) => ({ days: row.days || "", hours: row.hours || "" }))
    : COMPANY_CONTACT.hours.map(({ days, hours: when }) => ({ days, hours: when }));
  while (hours.length < 3) hours.push({ days: "", hours: "" });
  return {
    facebook: profileHref(chrome.footer?.socials, "facebook"),
    instagram: profileHref(chrome.footer?.socials, "instagram"),
    youtube: profileHref(chrome.footer?.socials, "youtube"),
    custom: [
      // X / LinkedIn links saved before they stopped being built-in rows.
      ...RETIRED_NETWORKS.flatMap(({ network, label }) => {
        const href = chrome.footer?.socials?.find((item) => item.network === network)?.href?.trim() ?? "";
        return href && !isGenericSocialHome(href) ? [{ label, href, icon: "" }] : [];
      }),
      ...(chrome.footer?.socials ?? [])
        .filter((item) => item.network === "custom")
        .map((item) => ({ label: item.label ?? "", href: item.href ?? "", icon: item.icon ?? "" })),
    ],
    whatsapp: typeof contact?.whatsapp === "string" ? contact.whatsapp : "",
    name: typeof contact?.name === "string" ? contact.name : COMPANY_CONTACT.name,
    title: typeof contact?.title === "string" ? contact.title : COMPANY_CONTACT.title,
    email: typeof contact?.email === "string" ? contact.email : COMPANY_CONTACT.email,
    brokerage: typeof contact?.brokerage === "string" ? contact.brokerage : COMPANY_CONTACT.brokerage,
    brokerageLogoUrl:
      typeof contact?.brokerageLogoUrl === "string" ? contact.brokerageLogoUrl : COMPANY_CONTACT.brokerageLogoUrl,
    brokerageLogoAlt:
      typeof contact?.brokerageLogoAlt === "string" ? contact.brokerageLogoAlt : COMPANY_CONTACT.brokerageLogoAlt,
    phones,
    address: typeof contact?.address === "string" ? contact.address : COMPANY_CONTACT.address,
    mapUrl: typeof contact?.mapUrl === "string" ? contact.mapUrl : COMPANY_CONTACT.mapUrl,
    hours,
  };
}

function applyCompany(chrome: ChromeDocument, view: CompanyView): ChromeDocument {
  const phones = view.phones.filter((phone) => phone.label.trim() || phone.display.trim());
  const hours = view.hours.filter((row) => row.days.trim() || row.hours.trim());
  return {
    ...chrome,
    footer: {
      ...chrome.footer,
      socials: [
        ...SOCIAL_NETWORKS.map((network) => ({
          network,
          href: view[network].trim(),
        })),
        ...view.custom.map((item) => ({
          network: "custom" as const,
          label: item.label,
          href: item.href.trim(),
          // Only stored when chosen; empty means "pick from the link".
          ...(item.icon.trim() ? { icon: item.icon.trim() } : {}),
        })),
      ],
    },
    contact: {
      ...chrome.contact,
      whatsapp: view.whatsapp.trim(),
      name: view.name,
      title: view.title,
      email: view.email,
      brokerage: view.brokerage,
      brokerageLogoUrl: view.brokerageLogoUrl.trim(),
      brokerageLogoAlt: view.brokerageLogoAlt,
      phones,
      address: view.address,
      mapUrl: view.mapUrl.trim(),
      hours,
    },
  };
}

function companyMatches(chrome: ChromeDocument, view: CompanyView) {
  const next = applyCompany(chrome, view);
  const currentSocials = chrome.footer?.socials ?? [];
  const socialsMatch =
    next.footer.socials.length === currentSocials.length &&
    next.footer.socials.every((item, index) => {
      const current = currentSocials[index];
      return (
        current?.network === item.network &&
        current.href === item.href &&
        (current.label ?? "") === (item.label ?? "") &&
        (current.icon ?? "") === ("icon" in item ? (item.icon ?? "") : "")
      );
    });
  const contact = chrome.contact;
  const savedPhones = contact?.phones ?? [];
  const savedHours = contact?.hours ?? [];
  return (
    socialsMatch &&
    (contact?.whatsapp ?? "") === view.whatsapp.trim() &&
    (contact?.name ?? "") === view.name &&
    (contact?.title ?? "") === view.title &&
    (contact?.email ?? "") === view.email &&
    (contact?.brokerage ?? "") === view.brokerage &&
    (contact?.brokerageLogoUrl ?? "") === view.brokerageLogoUrl.trim() &&
    (contact?.brokerageLogoAlt ?? "") === view.brokerageLogoAlt &&
    (contact?.address ?? "") === view.address &&
    (contact?.mapUrl ?? "") === view.mapUrl.trim() &&
    savedPhones.length === next.contact.phones!.length &&
    savedPhones.every((phone, index) => phone.label === next.contact.phones![index].label && phone.display === next.contact.phones![index].display) &&
    savedHours.length === next.contact.hours!.length &&
    savedHours.every((row, index) => row.days === next.contact.hours![index].days && row.hours === next.contact.hours![index].hours)
  );
}

export function SocialsContactEditor() {
  return (
    <DocumentEditor
      siteKey="chrome"
      title="Socials and contact"
      lede="Manage social profiles and the agent, brokerage logo and office details shown in the site footer. Save draft, preview, then publish."
      validate={validateChrome}
      previewOf={(draft) => ({ kind: "footer", document: draft })}
    >
      {(draft, update, errors) => (
        <SocialsContactForm chrome={draft as ChromeDocument} errors={errors} update={update} />
      )}
    </DocumentEditor>
  );
}

function SocialsContactForm({
  chrome,
  errors,
  update,
}: {
  chrome: ChromeDocument;
  errors: FieldErrors;
  update: (next: unknown) => void;
}) {
  const [tab, setTab] = useState<"socials" | "office">("socials");
  const view = viewFromChrome(chrome);
  useEffect(() => {
    const next = viewFromChrome(chrome);
    if (!companyMatches(chrome, next)) update(applyCompany(chrome, next));
  }, [chrome, update]);

  function write(next: CompanyView) {
    update(applyCompany(chrome, next));
  }

  const socialMeta: Record<
    SocialNetwork,
    { label: string; placeholder: string }
  > = {
    facebook: {
      label: "Facebook",
      placeholder: "https://www.facebook.com/your-page",
    },
    instagram: {
      label: "Instagram",
      placeholder: "https://www.instagram.com/your-handle",
    },
    youtube: {
      label: "YouTube",
      placeholder: "https://www.youtube.com/@your-channel",
    },
  };

  const socialRows = SOCIAL_NETWORKS.map((key, index) => ({
    key,
    label: socialMeta[key].label,
    value: view[key],
    placeholder: socialMeta[key].placeholder,
    error: errors[`footer.socials.${index}.href`],
    onChange: (value: string) => write({ ...view, [key]: value }),
  }));

  const customRows = view.custom.map((item, index) => ({
    ...item,
    // Custom profiles follow the five built-in networks in footer.socials.
    labelError: errors[`footer.socials.${SOCIAL_NETWORKS.length + index}.label`],
    hrefError: errors[`footer.socials.${SOCIAL_NETWORKS.length + index}.href`],
    iconError: errors[`footer.socials.${SOCIAL_NETWORKS.length + index}.icon`],
  }));
  const updateCustom = (index: number, patch: Partial<CustomSocial>) =>
    write({ ...view, custom: view.custom.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item)) });
  const removeCustom = (index: number) =>
    write({ ...view, custom: view.custom.filter((_, itemIndex) => itemIndex !== index) });
  const addCustom = () => write({ ...view, custom: [...view.custom, { label: "", href: "", icon: "" }] });
  const canAddCustom = view.custom.length < MAX_CUSTOM_SOCIALS;

  const socialSlotCount = SOCIAL_NETWORKS.length + view.custom.length;
  const filledSocials =
    socialRows.filter((row) => row.value.trim()).length +
    view.custom.filter((item) => item.href.trim()).length;
  const filledPhones = view.phones.filter((phone) => phone.label.trim() || phone.display.trim()).length;
  const filledHours = view.hours.filter((row) => row.days.trim() || row.hours.trim()).length;

  const updatePhone = (index: number, patch: Partial<CompanyView["phones"][number]>) =>
    write({ ...view, phones: view.phones.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item)) });
  const updateHours = (index: number, patch: Partial<CompanyView["hours"][number]>) =>
    write({ ...view, hours: view.hours.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item)) });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <StudioSegment label="Contact sections">
          <button type="button" className={segmentItem(tab === "socials")} aria-pressed={tab === "socials"} onClick={() => setTab("socials")}>
            Social profiles
            <span className="ml-1.5 font-normal tabular-nums opacity-70">
              {filledSocials}/{socialSlotCount}
            </span>
          </button>
          <button type="button" className={segmentItem(tab === "office")} aria-pressed={tab === "office"} onClick={() => setTab("office")}>
            Office details
            <span className="ml-1.5 font-normal tabular-nums opacity-70">
              {filledPhones} phones · {filledHours} hours
            </span>
          </button>
        </StudioSegment>
      </div>

      {tab === "socials" ? (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-6">
          <CardSection
            number={1}
            title="Social and video links"
            description="Facebook, Instagram and YouTube, plus any other network you add below (X, LinkedIn, TikTok...). Each URL must start with https. Leave a built-in field blank to hide that icon on the site."
          >
            <ul className="space-y-3">
              {socialRows.map((row) => {
                const set = Boolean(row.value.trim());
                return (
                  <li key={row.key} className="rounded-[10px] border border-studio-line bg-studio-soft p-3.5">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white text-caption font-bold uppercase text-studio-ink shadow-studio">
                          {row.label.slice(0, 1)}
                        </span>
                        <div className="min-w-0">
                          <p className="text-small font-semibold text-studio-ink">{row.label}</p>
                          <p className="text-caption text-studio-muted">{set ? "Visible on site" : "Hidden until a URL is added"}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {set ? <StatusBadge tone="success">Ready</StatusBadge> : <StatusBadge>Missing</StatusBadge>}
                        {set ? (
                          <a
                            href={row.value}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-caption font-semibold text-studio-ink-soft hover:bg-white hover:text-studio-ink"
                          >
                            Open
                            <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                          </a>
                        ) : null}
                      </div>
                    </div>
                    <TextControl
                      label={`${row.label} URL`}
                      value={row.value}
                      max={300}
                      error={row.error}
                      hint={row.placeholder}
                      onChange={row.onChange}
                    />
                  </li>
                );
              })}
            </ul>

            <div className="mt-5 border-t border-studio-line-soft pt-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-small font-semibold text-studio-ink">Other social links</p>
                  <p className="text-caption text-studio-muted">
                    X, LinkedIn, TikTok, Pinterest, a WhatsApp channel, a blog... any profile. Up to {MAX_CUSTOM_SOCIALS}.
                  </p>
                </div>
                <StudioButton type="button" variant="secondary" size="sm" onClick={addCustom} disabled={!canAddCustom}>
                  <Plus className="h-4 w-4" aria-hidden />
                  Add social link
                </StudioButton>
              </div>
              {customRows.length === 0 ? (
                <p className="rounded-[10px] border border-dashed border-studio-line px-3.5 py-4 text-center text-caption text-studio-muted">
                  No other links yet.
                </p>
              ) : (
                <ul className="space-y-3">
                  {customRows.map((row, index) => (
                    <li key={index} className="rounded-[10px] border border-studio-line bg-studio-soft p-3.5">
                      <div className="mb-3 flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#151515] text-white/80 shadow-studio">
                            <SocialIcon icon={resolveSocialIcon({ network: "custom", href: row.href, icon: row.icon })} size={14} />
                          </span>
                          <p className="min-w-0 truncate text-small font-semibold text-studio-ink">
                            {row.label.trim() || `Social link ${index + 1}`}
                          </p>
                        </div>
                        <div className="flex items-center gap-1">
                          {row.href.trim() ? (
                            <a
                              href={row.href}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-caption font-semibold text-studio-ink-soft hover:bg-white hover:text-studio-ink"
                            >
                              Open
                              <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                            </a>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => removeCustom(index)}
                            aria-label={`Remove ${row.label.trim() || `social link ${index + 1}`}`}
                            className="grid h-8 w-8 place-items-center rounded-lg text-studio-muted hover:bg-white hover:text-studio-danger"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden />
                          </button>
                        </div>
                      </div>
                      <FieldGrid columns={2}>
                        <TextControl
                          id={`custom-social-${index}-label`}
                          label="Name"
                          value={row.label}
                          max={30}
                          error={row.labelError}
                          hint="Shown in the footer, e.g. TikTok"
                          onChange={(label) => updateCustom(index, { label })}
                        />
                        <TextControl
                          id={`custom-social-${index}-href`}
                          label="URL"
                          value={row.href}
                          max={300}
                          error={row.hrefError}
                          hint="https://..."
                          onChange={(href) => updateCustom(index, { href })}
                        />
                      </FieldGrid>
                      <SocialIconPicker
                        index={index}
                        value={row.icon}
                        href={row.href}
                        error={row.iconError}
                        onChange={(icon) => updateCustom(index, { icon })}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </CardSection>

          <Card as="aside" className="lg:sticky lg:top-[calc(var(--studio-header-h,0px)+18px)]">
            <Eyebrow>Live checklist</Eyebrow>
            <div className="mt-3 grid grid-cols-3 gap-2">
              <MiniStat label="Ready" value={filledSocials} />
              <MiniStat label="Missing" value={socialSlotCount - filledSocials} />
              <MiniStat label="Total" value={socialSlotCount} />
            </div>
            <ul className="mt-4 divide-y divide-studio-line-soft text-small">
              {[
                ...socialRows.map((row) => ({ key: row.key, label: row.label, value: row.value })),
                ...view.custom.map((item, index) => ({
                  key: `custom-${index}`,
                  label: item.label.trim() || `Social link ${index + 1}`,
                  value: item.href,
                })),
              ].map((row) => (
                <li key={row.key} className="flex items-center justify-between gap-2 py-2">
                  <span className="min-w-0 truncate text-studio-ink">{row.label}</span>
                  <span className={row.value.trim() ? "font-semibold text-studio-success" : "text-studio-subtle"}>
                    {row.value.trim() ? "Ready" : "Missing"}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-6">
          <div className="min-w-0 space-y-[17px]">
            <StudioFormSection title="Agent and brokerage" description="Shown in the footer of every page. Clear the brokerage to hide that line.">
              <FieldGrid columns={2}>
                <TextControl label="Name" value={view.name} max={80} error={errors["contact.name"]} onChange={(name) => write({ ...view, name })} />
                <TextControl label="Title" value={view.title} max={80} error={errors["contact.title"]} onChange={(title) => write({ ...view, title })} />
                <TextControl label="Email" value={view.email} max={120} error={errors["contact.email"]} onChange={(email) => write({ ...view, email })} />
                <TextControl
                  label="Brokerage"
                  value={view.brokerage}
                  max={120}
                  error={errors["contact.brokerage"]}
                  hint="Brokerage of record, e.g. RE/MAX EXCELLENCE REAL ESTATE. BROKERAGE"
                  onChange={(brokerage) => write({ ...view, brokerage })}
                />
                <TextControl
                  label="WhatsApp number"
                  value={view.whatsapp}
                  max={32}
                  error={errors["contact.whatsapp"]}
                  hint="Digits with country code, e.g. 14168214200"
                  onChange={(whatsapp) => write({ ...view, whatsapp })}
                />
              </FieldGrid>
            </StudioFormSection>

            <StudioFormSection
              title="Brokerage logo"
              description="Shown beside the agent details in the footer, on a dark background, so a white or light logo reads best. Clear the URL to hide it."
            >
              <ImageControl
                label="Logo"
                url={view.brokerageLogoUrl}
                alt={view.brokerageLogoAlt}
                role="logo"
                error={errors["contact.brokerageLogoUrl"]}
                altError={errors["contact.brokerageLogoAlt"]}
                onChange={({ url, alt }) => write({ ...view, brokerageLogoUrl: url, brokerageLogoAlt: alt })}
              />
            </StudioFormSection>

            <StudioFormSection title="Phone numbers" description="Include country code the way a visitor would dial.">
              <ol className="space-y-2.5">
                {view.phones.map((phone, index) => (
                  <li key={index} className="rounded-[10px] border border-studio-line bg-studio-soft p-3.5">
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <p className="flex items-center gap-2 text-caption font-semibold text-studio-ink-soft">
                        <NumberBadge value={index + 1} />
                        Phone {index + 1}
                      </p>
                      {(phone.label.trim() || phone.display.trim()) && view.phones.length > 1 ? (
                        <button
                          type="button"
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-caption font-semibold text-studio-danger hover:bg-studio-danger-soft"
                          aria-label={`Clear phone ${index + 1}`}
                          onClick={() => updatePhone(index, { label: "", display: "" })}
                        >
                          <Eraser className="h-3.5 w-3.5" aria-hidden />
                          Clear
                        </button>
                      ) : null}
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <TextControl
                        label="Label"
                        value={phone.label}
                        max={24}
                        error={errors[`contact.phones.${index}.label`] || errors[`contact.phones.${index}`]}
                        hint="e.g. Direct"
                        onChange={(label) => updatePhone(index, { label })}
                      />
                      <TextControl
                        label="Number"
                        value={phone.display}
                        max={40}
                        error={errors[`contact.phones.${index}.display`]}
                        hint="+1 (416) 555-0100"
                        onChange={(display) => updatePhone(index, { display })}
                      />
                    </div>
                  </li>
                ))}
              </ol>
            </StudioFormSection>

            <StudioFormSection title="Location" description="Office address and map link.">
              <TextControl label="Office address" value={view.address} max={160} error={errors["contact.address"]} onChange={(address) => write({ ...view, address })} />
              <TextControl
                label="Google Maps link"
                value={view.mapUrl}
                max={300}
                error={errors["contact.mapUrl"]}
                hint="Full https maps link"
                onChange={(mapUrl) => write({ ...view, mapUrl })}
              />
            </StudioFormSection>

            <StudioFormSection
              title="Business hours"
              description="Saved for reference; not shown on the public site right now. Clear a row to remove it."
              defaultOpen={false}
             
            >
              <ol className="space-y-2.5">
                {view.hours.map((row, index) => (
                  <li key={index} className="flex items-start gap-3 rounded-[10px] border border-studio-line bg-studio-soft p-3.5">
                    <span className="mt-8 hidden sm:block">
                      <NumberBadge value={index + 1} />
                    </span>
                    <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-2">
                      <TextControl
                        label="Days"
                        value={row.days}
                        max={40}
                        error={errors[`contact.hours.${index}.days`] || errors[`contact.hours.${index}`]}
                        hint="Monday – Friday"
                        onChange={(days) => updateHours(index, { days })}
                      />
                      <TextControl
                        label="Hours"
                        value={row.hours}
                        max={40}
                        error={errors[`contact.hours.${index}.hours`]}
                        hint="9:00 AM – 7:00 PM"
                        onChange={(when) => updateHours(index, { hours: when })}
                      />
                    </div>
                  </li>
                ))}
              </ol>
            </StudioFormSection>
          </div>

          <Card as="aside" className="lg:sticky lg:top-[calc(var(--studio-header-h,0px)+18px)]">
            <Eyebrow>Contact card preview</Eyebrow>
            <div className="mt-3 space-y-3">
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-studio-accent-soft text-small font-bold text-studio-accent-dark" aria-hidden>
                  {(view.name.trim()[0] || "?").toUpperCase()}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[1.0625rem] font-semibold text-studio-ink">{view.name || "Name"}</p>
                  <p className="truncate text-small text-studio-muted">{view.title || "Title"}</p>
                </div>
              </div>
              <p className="flex items-center gap-2 break-all text-small text-studio-ink">
                <Mail className="h-4 w-4 shrink-0 text-studio-muted" aria-hidden />
                {view.email || "email@example.com"}
              </p>
              <div className="space-y-1.5 border-t border-studio-line pt-3 text-small text-studio-ink">
                {view.phones
                  .filter((phone) => phone.display.trim())
                  .map((phone, index) => (
                    <p key={index} className="flex items-center gap-2">
                      <Phone className="h-4 w-4 shrink-0 text-studio-muted" aria-hidden />
                      <span>
                        <span className="text-studio-muted">{phone.label || "Phone"}:</span> {phone.display}
                      </span>
                    </p>
                  ))}
                {!view.phones.some((phone) => phone.display.trim()) ? (
                  <p className="text-studio-subtle">No phone numbers yet</p>
                ) : null}
              </div>
              {view.brokerage.trim() ? (
                <p className="border-t border-studio-line pt-3 text-caption font-semibold uppercase tracking-[0.06em] text-studio-ink">
                  {view.brokerage}
                </p>
              ) : null}
              <p className="flex items-start gap-2 border-t border-studio-line pt-3 text-small text-studio-muted">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                {view.address || "Office address"}
              </p>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg bg-studio-soft px-2 py-1.5">
      <p className="text-[1rem] font-semibold leading-none tabular-nums text-studio-ink">{value}</p>
      <p className="mt-0.5 text-[0.625rem] font-semibold uppercase tracking-[0.08em] text-studio-muted">{label}</p>
    </div>
  );
}

export function SeoEditor() {
  return (
    <DocumentEditor
      siteKey="seo"
      title="Search and sharing"
      lede="Default title and description for search engines, plus the image used when someone shares the homepage."
      validate={validateSeo}
      previewOf={(draft) => ({ kind: "seo", document: draft })}
    >
      {(draft, update, errors, _setPreviewExtra, openPreview) => (
        <SeoForm
          seo={draft as SeoDocument}
          errors={errors}
          update={update as (next: SeoDocument) => void}
          openPreview={openPreview}
        />
      )}
    </DocumentEditor>
  );
}

function SeoForm({
  seo,
  errors,
  update,
  openPreview,
}: {
  seo: SeoDocument;
  errors: FieldErrors;
  update: (next: SeoDocument) => void;
  openPreview: () => void;
}) {
  const titleLen = seo.title.length;
  const descLen = seo.description.length;
  const titleTone = titleLen === 0 ? "empty" : titleLen <= 60 ? "good" : titleLen <= 70 ? "warn" : "bad";
  const descTone = descLen === 0 ? "empty" : descLen <= 155 ? "good" : descLen <= 160 ? "warn" : "bad";

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-6">
      <div className="min-w-0 space-y-[17px]">
        <CardSection
          number={1}
          title="Search defaults"
          description="Used when a page does not set its own title or description. Aim for ~60 / ~155 characters."
        >
          <div className="space-y-5">
            <div>
              <TextControl
                label="Default title"
                value={seo.title}
                max={70}
                error={errors.title}
                onChange={(title) => update({ ...seo, title })}
              />
              <SeoMeter length={titleLen} max={70} ideal={60} tone={titleTone} />
            </div>
            <div>
              <TextControl
                label="Default description"
                value={seo.description}
                max={160}
                multiline
                error={errors.description}
                onChange={(description) => update({ ...seo, description })}
              />
              <SeoMeter length={descLen} max={160} ideal={155} tone={descTone} />
            </div>
          </div>
        </CardSection>

        <CardSection
          number={2}
          title="Share image"
          description="Shown when the homepage link is shared on social apps. Recommended 1200×630."
          actions={
            <StudioButton type="button" variant="secondary" size="sm" onClick={openPreview}>
              <Eye className="h-4 w-4" aria-hidden />
              Open full preview
            </StudioButton>
          }
        >
          <ImageControl
            label="Share image URL"
            url={seo.shareImageUrl}
            alt={seo.shareImageAlt}
            role="section"
            error={errors.shareImageUrl}
            altError={errors.shareImageAlt}
            onChange={({ url, alt }) => update({ ...seo, shareImageUrl: url, shareImageAlt: alt })}
          />
        </CardSection>
      </div>

      <aside className="min-w-0 space-y-[17px] lg:sticky lg:top-[calc(var(--studio-header-h,0px)+18px)]">
        <Card>
          <Eyebrow>Google preview</Eyebrow>
          <div className="mt-3 space-y-1 rounded-[10px] border border-studio-line-soft bg-white p-3">
            {/* Search-result colours mimic Google on purpose. */}
            <p className="truncate text-caption text-[#202124]">homeatlas.ca</p>
            <p className="truncate text-[1.125rem] leading-snug text-[#1a0dab]">
              {seo.title.trim() || "Page title"}
            </p>
            <p className="line-clamp-2 text-small text-[#4d5156]">
              {seo.description.trim() || "Add a description to see how it reads in search results."}
            </p>
          </div>
        </Card>

        <Card padded={false} className="overflow-hidden">
          <div className="px-[17px] pb-3 pt-4 sm:px-6">
            <Eyebrow>Social share preview</Eyebrow>
          </div>
          <div className="mx-[17px] mb-[17px] overflow-hidden rounded-[10px] border border-studio-line sm:mx-6 sm:mb-6">
            {seo.shareImageUrl.trim() ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={seo.shareImageUrl} alt={seo.shareImageAlt || ""} className="aspect-[1.91/1] w-full object-cover" />
            ) : (
              <div className="grid aspect-[1.91/1] place-items-center bg-studio-soft text-caption text-studio-subtle">
                No share image yet
              </div>
            )}
            <div className="space-y-1 border-t border-studio-line bg-studio-soft px-3.5 py-3">
              <p className="text-[0.6875rem] uppercase tracking-wide text-studio-subtle">homeatlas.ca</p>
              <p className="line-clamp-2 text-small font-semibold text-studio-ink">{seo.title.trim() || "Page title"}</p>
              <p className="line-clamp-2 text-caption text-studio-muted">
                {seo.description.trim() || "Description appears here when the link is shared."}
              </p>
            </div>
          </div>
        </Card>
      </aside>
    </div>
  );
}

function SeoMeter({
  length,
  max,
  ideal,
  tone,
}: {
  length: number;
  max: number;
  ideal: number;
  tone: "empty" | "good" | "warn" | "bad";
}) {
  const pct = Math.min(100, Math.round((length / max) * 100));
  const color =
    tone === "good" ? "bg-studio-success" : tone === "warn" ? "bg-studio-warning" : tone === "bad" ? "bg-studio-danger" : "bg-studio-input";
  return (
    <div className="mt-1.5 space-y-1">
      <div className="h-[5px] overflow-hidden rounded-full bg-studio-line-soft">
        <div className={cn("h-full rounded-full transition-all", color)} style={{ width: `${pct}%` }} />
      </div>
      <p className={cn("text-caption", tone === "bad" ? "text-studio-danger" : tone === "warn" ? "text-studio-warning" : "text-studio-muted")}>
        {length}/{max} characters
        {tone === "good" ? ` · ideal around ${ideal}` : ""}
        {tone === "warn" ? " · a bit long" : ""}
        {tone === "bad" ? " · too long for search snippets" : ""}
      </p>
    </div>
  );
}

function EditorCard({
  id,
  number,
  title,
  lede,
  children,
}: {
  id?: string;
  number?: number;
  title: string;
  lede: string;
  children: ReactNode;
}) {
  return (
    <CardSection id={id} number={number} title={title} description={lede}>
      {children}
    </CardSection>
  );
}

/** Sticky numbered section index beside the cards on desktop; chip strip below 1024px. */
function NumberedLayout({ sections, children }: { sections: SectionNavItem[]; children: ReactNode }) {
  if (sections.length < 2) return <div className="min-w-0 space-y-[17px]">{children}</div>;
  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[245px_minmax(0,1fr)] lg:gap-6">
      <SectionNav items={sections} />
      <div className="min-w-0 space-y-[17px]">{children}</div>
    </div>
  );
}

/**
 * Icon for a custom social link: Auto (from the link), a built-in icon, or an
 * uploaded image. Every choice is drawn as a round footer icon, like Facebook.
 */
function SocialIconPicker({
  index,
  value,
  href,
  error,
  onChange,
}: {
  index: number;
  value: string;
  href: string;
  error?: string;
  onChange: (icon: string) => void;
}) {
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const uploaded = isIconImageUrl(value) ? value : "";
  const inputId = `custom-social-${index}-icon-file`;

  async function upload(file: File) {
    setUploadError(null);
    if (file.size > 2 * 1024 * 1024) {
      setUploadError("Icons must be 2 MB or smaller.");
      return;
    }
    const body = new FormData();
    body.append("file", file);
    body.append("role", "icon");
    setUploading(true);
    try {
      const response = await fetch("/api/studio/site/media", { method: "POST", body });
      const data = await response.json().catch(() => null);
      if (!response.ok || typeof data?.url !== "string") {
        setUploadError(typeof data?.error === "string" ? data.error : "Could not upload that icon.");
        return;
      }
      onChange(data.url);
    } catch {
      setUploadError("Could not upload that icon.");
    } finally {
      setUploading(false);
    }
  }

  const tile = (selected: boolean) =>
    cn(
      "grid h-9 w-9 shrink-0 place-items-center rounded-full border bg-[#151515] text-white/70 transition-colors hover:text-white",
      selected ? "border-studio-ink ring-2 ring-studio-ink ring-offset-2 ring-offset-studio-soft" : "border-transparent",
    );

  return (
    <div className="mt-3">
      <p className="mb-2 text-small font-medium text-studio-ink">Icon</p>
      <div role="radiogroup" aria-label="Icon" className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          role="radio"
          aria-checked={!value}
          title="Auto: picked from the link"
          onClick={() => onChange("")}
          className={cn(tile(!value), "w-auto gap-1.5 px-3 text-caption font-semibold")}
        >
          <SocialIcon icon={resolveSocialIcon({ network: "custom", href })} size={13} />
          Auto
        </button>
        {SOCIAL_ICON_OPTIONS.map((option) => (
          <button
            key={option.key}
            type="button"
            role="radio"
            aria-checked={value === option.key}
            aria-label={option.label}
            title={option.label}
            onClick={() => onChange(option.key)}
            className={tile(value === option.key)}
          >
            <SocialIcon icon={resolveSocialIcon({ network: "custom", href: "", icon: option.key })} size={14} />
          </button>
        ))}
        {isLibraryIcon(value) ? (
          <button
            type="button"
            role="radio"
            aria-checked
            aria-label="Library icon"
            title="Library icon"
            className={tile(true)}
          >
            <SocialIcon icon={resolveSocialIcon({ network: "custom", href: "", icon: value })} size={14} />
          </button>
        ) : null}
        {uploaded ? (
          <button
            type="button"
            role="radio"
            aria-checked
            aria-label="Uploaded icon"
            title="Uploaded icon"
            className={tile(true)}
          >
            <SocialIcon icon={{ kind: "image", url: uploaded }} size={14} />
          </button>
        ) : null}
        <label
          htmlFor={inputId}
          className={cn(
            "inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-studio-line bg-white px-3 text-caption font-semibold text-studio-ink hover:bg-studio-hover",
            uploading && "pointer-events-none opacity-60",
          )}
        >
          <Upload className="h-3.5 w-3.5" aria-hidden />
          {uploading ? "Uploading…" : uploaded ? "Replace icon" : "Upload icon"}
        </label>
        <input
          id={inputId}
          type="file"
          accept="image/png,image/webp"
          className="sr-only"
          disabled={uploading}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void upload(file);
          }}
        />
      </div>
      <div className="mt-3 max-w-sm">
        <IconPicker
          label="Or pick from the icon library"
          value={isLibraryIcon(value) ? value : ""}
          onChange={onChange}
          allowEmpty
          emptyLabel="Auto (from the link)"
        />
      </div>
      <p className={cn("mt-2 text-caption", error || uploadError ? "text-studio-danger" : "text-studio-muted")}>
        {error ||
          uploadError ||
          "Auto picks the icon from the link. To upload your own, use a square PNG with a transparent background, at least 32×32."}
      </p>
    </div>
  );
}
