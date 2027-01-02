import {
  CREA_ACCURACY,
  CREA_COPYRIGHT,
  CREA_OPERATOR,
  CREA_TRADEMARKS,
  TRREB_ACCURACY,
  TRREB_BONA_FIDE,
  trrebCopyright,
} from "@/lib/legal/notices";

/** Copy taken from the live HomeAtlas site (estate-4u.com), July 2026 legal pages and the About / Contact records. */

export const COMPANY_UPDATED = "January 2027";

export const COMPANY_CONTACT = {
  name: "Gunneet Singh",
  title: "REALTOR®",
  email: "info@homeatlas.ca",
  brokerage: "RE/MAX EXCELLENCE REAL ESTATE. BROKERAGE",
  brokerageLogoUrl: "/images/company/remax-excellence-logo.png",
  brokerageLogoAlt: "RE/MAX Excellence Real Estate Brokerage",
  phones: [
    { label: "Direct", display: "+1 (416) 821-4200", tel: "+14168214200" },
    { label: "Sales", display: "+1 (647) 515-2000", tel: "+16475152000" },
  ],
  address: "115 Matheson Blvd W, Unit 102, Mississauga L5R 1C6",
  mapUrl: "https://maps.app.goo.gl/UCdgZUYWUuVkrRAe9",
  hours: [
    { days: "Monday – Friday", hours: "9:00 AM – 7:00 PM" },
    { days: "Saturday", hours: "10:00 AM – 5:00 PM" },
    { days: "Sunday", hours: "By appointment" },
  ],
};

export const COMPANY_SOCIALS = [
  { network: "facebook" as const, label: "Facebook", href: "https://www.facebook.com/estate4uprec/" },
  { network: "instagram" as const, label: "Instagram", href: "https://www.instagram.com/estate4uprec/" },
  { network: "youtube" as const, label: "YouTube", href: "https://www.youtube.com/channel/UC7g87rmbTk4N8v5n4QAGfWw" },
];

/** Bare network homepages left in older footer content. A real profile has a path. */
export function isGenericSocialHome(href: string): boolean {
  try {
    const url = new URL(href);
    const host = url.hostname.replace(/^www\./, "");
    const path = url.pathname.replace(/\/$/, "");
    return ["facebook.com", "instagram.com", "x.com", "twitter.com", "linkedin.com", "youtube.com"].includes(host) && path === "";
  } catch {
    return false;
  }
}

export function resolveSocials<T extends { network: string; href: string }>(socials?: T[] | null): T[] {
  const incoming = (socials ?? []).filter((item) => item.href);
  const useFallback = incoming.length === 0 || incoming.every((item) => isGenericSocialHome(item.href));
  return (useFallback ? COMPANY_SOCIALS : incoming) as T[];
}

function phoneTel(display: string): string {
  const digits = display.replace(/\D/g, "");
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length >= 11 && digits.length <= 15) return `+${digits}`;
  return "";
}

/** Published chrome wins. Blank or missing fields keep the built-in HomeAtlas details. */
export function resolveCompanyContact(contact?: {
  name?: string;
  title?: string;
  email?: string;
  brokerage?: string;
  brokerageLogoUrl?: string;
  brokerageLogoAlt?: string;
  phones?: Array<{ label?: string; display?: string }>;
  address?: string;
  mapUrl?: string;
  hours?: Array<{ days?: string; hours?: string }>;
} | null) {
  if (!contact) return COMPANY_CONTACT;
  const phones = Array.isArray(contact.phones)
    ? contact.phones.flatMap((phone) => {
        const display = phone?.display?.trim() || "";
        const label = phone?.label?.trim() || "";
        const tel = phoneTel(display);
        if (!display || !tel) return [];
        return [{ label: label || "Phone", display, tel }];
      })
    : [];
  const hours = Array.isArray(contact.hours)
    ? contact.hours.flatMap((row) => {
        const days = row?.days?.trim() || "";
        const when = row?.hours?.trim() || "";
        if (!days || !when) return [];
        return [{ days, hours: when }];
      })
    : [];
  return {
    name: contact.name?.trim() || COMPANY_CONTACT.name,
    title: contact.title?.trim() || COMPANY_CONTACT.title,
    email: contact.email?.trim() || COMPANY_CONTACT.email,
    // Missing means never set (older publish): keep the default. Blank hides it.
    brokerage: typeof contact.brokerage === "string" ? contact.brokerage.trim() : COMPANY_CONTACT.brokerage,
    brokerageLogoUrl:
      typeof contact.brokerageLogoUrl === "string" ? contact.brokerageLogoUrl.trim() : COMPANY_CONTACT.brokerageLogoUrl,
    brokerageLogoAlt: contact.brokerageLogoAlt?.trim() || COMPANY_CONTACT.brokerageLogoAlt,
    phones: phones.length ? phones : COMPANY_CONTACT.phones,
    address: contact.address?.trim() || COMPANY_CONTACT.address,
    mapUrl: contact.mapUrl?.trim() || COMPANY_CONTACT.mapUrl,
    hours: hours.length ? hours : COMPANY_CONTACT.hours,
  };
}

export interface LegalSection {
  title: string;
  body: string;
  aside?: string;
  /** Shown in bold: consent the board rules ask us to make prominent. */
  strong?: boolean;
}

export const TERMS: LegalSection[] = [
  { title: "1. Acceptance of Terms", body: "By accessing or using the HomeAtlas website and services, you agree to be bound by these Terms of Use. If you do not agree with any part of these terms, you may not use our services. These terms apply to all visitors, users, and others who access or use our website." },
  { title: "2. Use of Services", body: "Our services are provided for informational and real estate inquiry purposes only. You agree to use our website lawfully and not to misuse any information presented. You may not reproduce, duplicate, copy, sell, or exploit any portion of the service without our express written permission." },
  { title: "3. MLS® Listing Data: Our Relationship With You", body: "When you register to see sold prices, price history, estimates and other MLS® information that is not public, you enter into a lawful broker-consumer relationship with the brokerage that operates this website. These terms do not create a financial obligation for you, and they do not create a representation agreement between you and the brokerage. Any representation agreement would be a separate document that you sign." },
  { title: "4. MLS® Listing Data: How You May Use It", body: "By registering and by using this website you agree that: (a) all information you get from this website is for your personal, non-commercial use only; (b) you have a bona fide interest in the purchase, sale or lease of real estate of the type shown here; (c) you will not copy, redistribute or retransmit any of the information, except in connection with your own consideration of the purchase, sale or lease of an individual property; (d) you will not display, post, disseminate, distribute, publish, broadcast, transfer, sell or sublicense the information to anyone, and you will not use scraping (including screen scraping and database scraping), data mining or any other activity intended to collect, store, reorganize, summarize or manipulate it; and (e) you will keep your password to yourself and give your real name and a working email address. If you work in real estate or plan to use the data for business, you may not register as a consumer." },
  { title: "5. MLS® Listing Data: Ownership", body: `You acknowledge PropTx Innovations Inc.'s (PropTx) and the Toronto Regional Real Estate Board's (TRREB) ownership of, and the validity of their copyright in, the MLS® data and the MLS® database. ${trrebCopyright()} ${TRREB_BONA_FIDE} ${TRREB_ACCURACY}` },
  { title: "6. MLS® Listing Data: Access, Checks and Expiry", body: "You authorize PropTx, its Members and their authorized representatives to access this website to verify compliance with the applicable rules and to monitor how Members' listings are displayed. For this we keep a record of your registration, your agreement to these terms and the MLS® information opened with your account. Access to sold data lasts 90 days at a time; we then ask you to confirm your interest again. You are signed out after 60 minutes without activity. One search lists at most 100 sold homes. We may pause or end access that looks automated or commercial." },
  { title: "7. Listings From The Canadian Real Estate Association (CREA)", body: [CREA_OPERATOR, CREA_ACCURACY, CREA_COPYRIGHT, CREA_TRADEMARKS].join("\n\n") },
  { title: "8. Real Estate Information Disclaimer", body: "All property listings, pricing, floor plans, incentives, and deposit structures displayed on this website are for informational purposes only and are subject to change without notice. HomeAtlas makes no representations or warranties regarding the accuracy, completeness, or fitness for any particular purpose of any information provided. Always verify details directly with the builder or listing agent." },
  { title: "9. Intellectual Property", body: "All content on this website — including text, graphics, logos, images, and software — is the property of HomeAtlas or its content suppliers and is protected by Canadian and international copyright laws. Unauthorized use of our content is prohibited." },
  { title: "10. Privacy", body: "Your use of our website is also governed by our Privacy Policy, which is incorporated by reference into these Terms of Use. Please review our Privacy Policy to understand our practices." },
  { title: "11. Third-Party Links", body: "Our website may contain links to third-party websites that are not owned or controlled by HomeAtlas. We have no control over and assume no responsibility for the content, privacy policies, or practices of any third-party websites. We strongly advise you to read the terms and conditions and privacy policies of any third-party websites you visit." },
  { title: "12. Limitation of Liability", body: "To the maximum extent permitted by law, HomeAtlas shall not be liable for any indirect, incidental, special, consequential, or punitive damages resulting from your use or inability to use the service, even if HomeAtlas has been advised of the possibility of such damages." },
  { title: "13. Indemnification", body: "You agree to defend, indemnify, and hold harmless HomeAtlas, its agents, and employees from any claims, liabilities, damages, losses, and expenses arising out of your use of the website or violation of these terms." },
  { title: "14. Governing Law", body: "These Terms shall be governed by and construed in accordance with the laws of the Province of Ontario and the federal laws of Canada applicable therein, without regard to conflict of law provisions." },
  { title: "15. Changes to Terms", body: "HomeAtlas reserves the right to modify these terms at any time. If a change matters to your access to sold data, we will ask you to accept the new terms. We will notify users of other changes by updating the date at the top of this page. Continued use of the service after changes constitutes acceptance of the revised terms." },
  { title: "16. Contact", body: "If you have any questions about these Terms of Use, please contact us at info@homeatlas.ca or call +1 (416) 821-4200." },
];

export const PRIVACY: LegalSection[] = [
  { title: "1. Your Consent: MLS® Data, PropTx and TRREB", strong: true, body: "By registering for an account you consent to our collecting, using and disclosing your personal information as set out in this policy. This includes your name, email address, phone number, IP address, the date you accepted our Terms of Use, and a record of the MLS® listings, sold prices and searches you open while signed in. We may share this information with PropTx Innovations Inc. and the Toronto Regional Real Estate Board (TRREB) for auditing and/or legal purposes, including to check that MLS® data is used only as their rules allow. If you do not consent, please do not register; you can still browse homes for sale without an account." },
  { title: "2. Information We Collect", body: "We collect information you provide directly to us, such as when you fill out a contact form, register for VIP access, request a consultation, or communicate with us. This may include your name, email address, phone number, and any preferences or notes you share. We also automatically collect certain information when you visit our website, including your IP address, browser type, pages visited, and time spent on the site." },
  { title: "3. How We Use Your Information", body: "We use the information we collect to respond to your inquiries and provide real estate services, send you property listings, pricing updates, and market insights you request, improve our website and services, comply with legal obligations, and communicate important updates about properties you've expressed interest in. We do not sell your personal information to third parties." },
  { title: "4. Cookies and Tracking", body: "We use cookies and similar tracking technologies to enhance your browsing experience, remember your preferences, and analyze website traffic. You can control cookie settings through your browser preferences. Please see our Cookie Policy for more details." },
  { title: "5. Information Sharing", body: "We may share your information with trusted service providers who assist us in operating our website and conducting our business, subject to confidentiality agreements. We may also share information when required by law or to protect our rights. We may share de-identified, aggregated data that cannot reasonably be used to identify you." },
  { title: "6. Data Retention", body: "We retain your personal information for as long as necessary to provide our services and comply with legal obligations. Records of access to MLS® sold data are kept for about 13 months, because board rules require them for at least 180 days after your access ends, and then deleted. You may request deletion of your personal information at any time by contacting us at info@homeatlas.ca." },
  { title: "7. Your Rights (PIPEDA)", body: "Under Canada's Personal Information Protection and Electronic Documents Act (PIPEDA), you have the right to access your personal information we hold, correct inaccurate information, withdraw consent for certain uses, and request deletion of your data. To exercise these rights, please contact our Privacy Officer at info@homeatlas.ca." },
  { title: "8. Canada's Anti-Spam Legislation (CASL)", body: "We comply with Canada's Anti-Spam Legislation (CASL). We will only send you commercial electronic messages (CEMs) — including emails, text messages, or other electronic communications promoting our services — if you have provided express or implied consent to receive them. Express consent is obtained when you actively opt in (e.g., checking a subscription box or submitting a contact form). Implied consent may exist where you have an existing business relationship with us, such as a prior purchase or inquiry within the preceding two years. Every CEM we send includes: a clear identification of HomeAtlas as the sender, our contact information, and a simple, functional unsubscribe mechanism. You may withdraw your consent at any time by clicking the unsubscribe link in any of our emails or by contacting us at info@homeatlas.ca. Unsubscribe requests are honoured within 10 business days. We do not send unsolicited commercial messages and we do not share your contact information with third parties for the purpose of sending you their marketing materials." },
  { title: "9. Security", body: "We implement appropriate technical and organizational measures to protect your personal information against unauthorized access, alteration, disclosure, or destruction. However, no method of transmission over the internet is 100% secure, and we cannot guarantee absolute security." },
  { title: "10. Third-Party Services", body: "Our website may use third-party services such as QuickAdPro (for lead capture forms) and Google Maps (for location features). These services have their own privacy policies governing the use of your information. We encourage you to review their policies. When you open a listing that comes from CREA's Data Distribution Facility (DDF®), we report the view to CREA, as its rules require: the listing number, the page you came from, your IP address and a random device number that does not name you." },
  { title: "11. Information About Your Own Property", body: "If a listing on this website shows personal information about you or your property and you want it removed or corrected, write to info@homeatlas.ca. We will pass your request to PropTx and to the listing brokerage without delay." },
  { title: "12. Children's Privacy", body: "Our services are not directed to individuals under the age of 18. We do not knowingly collect personal information from children. If you believe we have inadvertently collected such information, please contact us immediately." },
  { title: "13. Changes to This Policy", body: "We may update this Privacy Policy from time to time. We will notify you of significant changes by posting a notice on our website. Your continued use of our services after changes are posted constitutes your acceptance of the updated policy." },
  { title: "14. Contact Our Privacy Officer", body: "If you have questions, concerns, or requests regarding your personal information or this Privacy Policy, please contact us at: info@homeatlas.ca | +1 (416) 821-4200 | 100 Milverton Dr #610, Mississauga, Ontario, L5R 4H1." },
];

export const COOKIES: LegalSection[] = [
  { title: "Strictly Necessary Cookies", aside: "Required · Examples: session cookies, security tokens, and the random device number used for listing view counts that CREA requires", body: "These cookies are essential for the website to function and cannot be switched off. They are usually set in response to actions you take, such as setting privacy preferences, logging in, or filling in forms." },
  { title: "Performance & Analytics Cookies", aside: "Optional · Examples: Google Analytics, session duration tracking", body: "These cookies allow us to count visits and traffic sources so we can measure and improve website performance. They help us know which pages are most popular and see how visitors move around the site. All information collected is aggregated and therefore anonymous." },
  { title: "Functional Cookies", aside: "Optional · Examples: QuickAdPro form preferences", body: "These cookies enable the website to provide enhanced functionality and personalisation. They may be set by us or by third-party providers whose services we use, such as our lead capture forms." },
  { title: "Marketing Cookies", aside: "Optional · Examples: Meta Pixel, Google Ads tracking", body: "These cookies may be set through our site by our advertising partners. They may be used to build a profile of your interests and show you relevant adverts on other sites. They do not store directly personal information, but are based on uniquely identifying your browser and internet device." },
  { title: "What Are Cookies?", body: "Cookies are small text files that are placed on your device when you visit a website. They are widely used to make websites work more efficiently and to provide information to website owners. Cookies can be 'session cookies' that are deleted when you close your browser, or 'persistent cookies' that remain on your device for a set period of time." },
  { title: "How We Use Cookies", body: "We use cookies to remember your preferences and settings, analyse how you use our website, improve the functionality and performance of our site, and provide relevant content and advertising. We do not use cookies to collect sensitive personal information." },
  { title: "Third-Party Cookies", body: "Some cookies are placed by third-party services that appear on our website. These include QuickAdPro (lead capture forms) and Google Maps (location services). These third parties have their own privacy and cookie policies." },
  { title: "Managing Cookies", body: "You can change your choices at any time with Cookie settings in the footer. You can also control and manage cookies through your browser settings. Most browsers allow you to refuse cookies, accept or reject specific cookies, or delete cookies already stored on your device. Please note that disabling certain cookies may affect the functionality of our website." },
  { title: "Browser Controls", body: "To manage cookies in your browser: Chrome — Settings > Privacy and Security > Cookies and other site data. Firefox — Options > Privacy & Security > Cookies and Site Data. Safari — Preferences > Privacy. Edge — Settings > Cookies and Site Permissions." },
  { title: "Changes to This Policy", body: "We may update this Cookie Policy from time to time to reflect changes in our practices or for legal, operational, or regulatory reasons. Please revisit this page periodically to stay informed about our use of cookies." },
];
