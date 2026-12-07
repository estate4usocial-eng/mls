"use client";

import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { StudioButton } from "@/components/studio/StudioButton";
import { StudioFormSection } from "@/components/studio/StudioFormSection";
import { FieldGrid, StatusBadge } from "@/components/studio/ui";
import { DocumentEditor } from "@/components/studio/site/DocumentEditor";
import { ImageControl, TextControl } from "@/components/studio/site/fields";
import { Field, Select } from "@/components/ui/Field";
import defaults from "@/lib/site/defaults.json";
import {
  TESTIMONIALS_MAX,
  type ChromeDocument,
  type Testimonial,
  type TestimonialsBlock,
} from "@/lib/site/types";
import { validateChrome, type FieldErrors } from "@/lib/site/validate";

const EMPTY_REVIEW: Testimonial = { quote: "", name: "", detail: "", source: "", rating: 5, photoUrl: "" };

/** Studio → Testimonials: the seller reviews band on /sell (stored in the chrome document). */
export function TestimonialsEditor() {
  return (
    <DocumentEditor
      siteKey="chrome"
      title="Testimonials"
      lede="Seller reviews shown on the Sell page. Add only real reviews from real clients, with their permission. The section stays hidden until at least one review is published."
      validate={validateChrome}
      previewOf={(draft) => ({ kind: "testimonials", document: draft })}
    >
      {(draft, update, errors) => (
        <TestimonialsForm chrome={draft as ChromeDocument} errors={errors} update={update} />
      )}
    </DocumentEditor>
  );
}

function blockOf(chrome: ChromeDocument): TestimonialsBlock {
  const fallback = defaults.chrome.testimonials as TestimonialsBlock;
  const block = chrome.testimonials;
  return {
    eyebrow: typeof block?.eyebrow === "string" ? block.eyebrow : fallback.eyebrow,
    heading: typeof block?.heading === "string" ? block.heading : fallback.heading,
    items: Array.isArray(block?.items) ? block.items.map((item) => ({ ...EMPTY_REVIEW, ...item })) : [],
  };
}

function TestimonialsForm({
  chrome,
  errors,
  update,
}: {
  chrome: ChromeDocument;
  errors: FieldErrors;
  update: (next: unknown) => void;
}) {
  const block = blockOf(chrome);
  const write = (next: Partial<TestimonialsBlock>) =>
    update({ ...chrome, testimonials: { ...block, ...next } });
  const setItem = (index: number, patch: Partial<Testimonial>) =>
    write({ items: block.items.map((item, i) => (i === index ? { ...item, ...patch } : item)) });
  const move = (index: number, delta: -1 | 1) => {
    const items = [...block.items];
    const [row] = items.splice(index, 1);
    items.splice(index + delta, 0, row);
    write({ items });
  };
  const full = block.items.length >= TESTIMONIALS_MAX;

  return (
    <div className="min-w-0 space-y-[17px]">
      <StudioFormSection title="Section heading" description="The small label and the heading above the reviews.">
        <FieldGrid columns={2}>
          <TextControl
            id="testimonials-eyebrow"
            label="Label"
            value={block.eyebrow}
            max={40}
            error={errors["testimonials.eyebrow"]}
            onChange={(eyebrow) => write({ eyebrow })}
          />
          <TextControl
            id="testimonials-heading"
            label="Heading"
            value={block.heading}
            max={80}
            error={errors["testimonials.heading"]}
            onChange={(heading) => write({ heading })}
          />
        </FieldGrid>
      </StudioFormSection>

      {errors["testimonials.items"] ? (
        <p className="text-small text-studio-danger" role="alert">
          {errors["testimonials.items"]}
        </p>
      ) : null}

      {block.items.length === 0 ? (
        <div className="rounded-studio-card border border-dashed border-studio-input bg-white px-6 py-10 text-center">
          <p className="text-small font-semibold text-studio-ink">No reviews yet</p>
          <p className="mx-auto mt-1 max-w-md text-caption text-studio-muted">
            The reviews section is hidden on the Sell page until you add one and publish.
          </p>
        </div>
      ) : null}

      {block.items.map((item, index) => {
        const path = `testimonials.items.${index}`;
        const n = index + 1;
        const ready = item.quote.trim() && item.name.trim();
        return (
          <StudioFormSection
            key={index}
            title={`Review ${n}${item.name.trim() ? ` · ${item.name.trim()}` : ""}`}
            badge={ready ? <StatusBadge tone="success">Ready</StatusBadge> : <StatusBadge>Incomplete</StatusBadge>}
          >
            <div className="space-y-4">
              <TextControl
                id={`review-${n}-quote`}
                label="Quote"
                multiline
                value={item.quote}
                max={400}
                error={errors[`${path}.quote`]}
                onChange={(quote) => setItem(index, { quote })}
              />
              <FieldGrid columns={2}>
                <TextControl
                  id={`review-${n}-name`}
                  label="Name"
                  value={item.name}
                  max={60}
                  hint="As the client agreed to be named, e.g. Priya S."
                  error={errors[`${path}.name`]}
                  onChange={(name) => setItem(index, { name })}
                />
                <TextControl
                  id={`review-${n}-detail`}
                  label="Detail (optional)"
                  value={item.detail}
                  max={80}
                  hint="e.g. Sold a detached home in Mississauga"
                  error={errors[`${path}.detail`]}
                  onChange={(detail) => setItem(index, { detail })}
                />
                <TextControl
                  id={`review-${n}-source`}
                  label="Source (optional)"
                  value={item.source}
                  max={40}
                  hint="Where it was left, e.g. Google review"
                  error={errors[`${path}.source`]}
                  onChange={(source) => setItem(index, { source })}
                />
                <Field label="Stars" htmlFor={`review-${n}-rating`} error={errors[`${path}.rating`]}>
                  <Select
                    id={`review-${n}-rating`}
                    value={String(item.rating)}
                    onChange={(event) => setItem(index, { rating: Number(event.target.value) })}
                  >
                    {[5, 4, 3, 2, 1].map((value) => (
                      <option key={value} value={value}>
                        {value} {value === 1 ? "star" : "stars"}
                      </option>
                    ))}
                    <option value={0}>No stars</option>
                  </Select>
                </Field>
              </FieldGrid>
              <ImageControl
                label={`Review ${n} photo (optional)`}
                role="avatar"
                url={item.photoUrl}
                alt=""
                error={errors[`${path}.photoUrl`]}
                onChange={({ url }) => setItem(index, { photoUrl: url })}
              />
              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-studio-line-soft pt-3">
                <StudioButton
                  variant="ghost"
                  disabled={index === 0}
                  aria-label={`Move review ${n} up`}
                  onClick={() => move(index, -1)}
                >
                  <ArrowUp className="h-3.5 w-3.5" aria-hidden />
                  Up
                </StudioButton>
                <StudioButton
                  variant="ghost"
                  disabled={index === block.items.length - 1}
                  aria-label={`Move review ${n} down`}
                  onClick={() => move(index, 1)}
                >
                  <ArrowDown className="h-3.5 w-3.5" aria-hidden />
                  Down
                </StudioButton>
                <StudioButton
                  variant="danger-outline"
                  aria-label={`Remove review ${n}`}
                  onClick={() => write({ items: block.items.filter((_, i) => i !== index) })}
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden />
                  Remove
                </StudioButton>
              </div>
            </div>
          </StudioFormSection>
        );
      })}

      <div className="flex flex-wrap items-center gap-3">
        <StudioButton
          variant="secondary"
          disabled={full}
          onClick={() => write({ items: [...block.items, { ...EMPTY_REVIEW }] })}
        >
          <Plus className="h-3.5 w-3.5" aria-hidden />
          Add review
        </StudioButton>
        <span className="text-caption text-studio-muted">
          {block.items.length}/{TESTIMONIALS_MAX} reviews
        </span>
      </div>
    </div>
  );
}
