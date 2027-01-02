import { PRIVACY, TERMS } from "@/lib/content/company";

/** The Terms of Use and the consent part of the Privacy Policy, in full, to read before agreeing. */
export function TermsScrollBox({ className = "h-56" }: { className?: string }) {
  const sections = [...TERMS, ...PRIVACY.filter((section) => section.strong)];
  return (
    <div
      tabIndex={0}
      role="region"
      aria-label="Terms of Use and privacy consent"
      className={`${className} space-y-3 overflow-y-auto overscroll-contain rounded-control border border-line bg-surface-alt p-3 text-caption leading-relaxed text-ink-muted`}
    >
      {sections.map((section) => (
        <section key={section.title}>
          <h3 className="font-semibold text-ink">{section.title}</h3>
          <p className={section.strong ? "mt-0.5 font-bold text-ink" : "mt-0.5"}>{section.body}</p>
        </section>
      ))}
    </div>
  );
}
