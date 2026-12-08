"use client";

import { Input, NumericInput, Textarea } from "@/components/ui/Field";
import { PhoneInput } from "@/components/ui/PhoneInput";
import { controlProps, type StepProps } from "@/components/sell/form";
import { ListCard, ListField } from "@/components/sell/ListField";
import { sectionAnchor, sectionNumber } from "@/components/sell/sections";

/** Pricing & contact — stacked card layout matching /home-evaluation. */
export function PricingStep({ form, errors, set }: StepProps) {
  const rent = form.purpose === "rent";

  return (
    <div className="space-y-4">
      <ListCard
        id={sectionAnchor("pricing")}
        step={sectionNumber("pricing", form)}
        title="Pricing"
        description="Your asking price, availability and a short description."
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <ListField
            label={rent ? "Monthly rent" : "Asking price"}
            htmlFor={controlProps("asking_price", errors).id}
            required
            error={errors.asking_price}
          >
            <NumericInput
              {...controlProps("asking_price", errors)}
              size="sm"
              decimals={2}
              value={form.asking_price}
              onChange={(event) => set("asking_price", event.target.value)}
              placeholder="$"
            />
          </ListField>
          <ListField
            label={rent ? "Available from" : "Possession"}
            htmlFor={controlProps("available_from", errors).id}
            required
            error={errors.available_from}
          >
            <Input
              {...controlProps("available_from", errors)}
              size="sm"
              type="date"
              value={form.available_from}
              onChange={(event) => set("available_from", event.target.value)}
            />
          </ListField>
        </div>
        <ListField
          label="Description"
          htmlFor={controlProps("description", errors).id}
          required
          error={errors.description}
          hint="Layout, upgrades, parking, what makes it stand out."
        >
          <Textarea
            {...controlProps("description", errors)}
            size="sm"
            value={form.description}
            onChange={(event) => set("description", event.target.value)}
            rows={4}
            maxLength={5000}
          />
        </ListField>
      </ListCard>

      <ListCard
        id={sectionAnchor("contact")}
        step={sectionNumber("contact", form)}
        title="Contact for review team"
        description="Kept private — buyers reach you through HomeAtlas."
      >
        <ListField
          label="Full name"
          htmlFor={controlProps("contact_name", errors).id}
          required
          error={errors.contact_name}
        >
          <Input
            {...controlProps("contact_name", errors)}
            size="sm"
            value={form.contact_name}
            onChange={(event) => set("contact_name", event.target.value)}
            autoComplete="name"
            maxLength={255}
          />
        </ListField>
        <div className="grid gap-3 sm:grid-cols-2">
          <ListField
            label="Email"
            htmlFor={controlProps("contact_email", errors).id}
            required
            error={errors.contact_email}
          >
            <Input
              {...controlProps("contact_email", errors)}
              size="sm"
              type="email"
              value={form.contact_email}
              onChange={(event) => set("contact_email", event.target.value)}
              autoComplete="email"
            />
          </ListField>
          <ListField
            label="Phone"
            htmlFor={controlProps("contact_phone", errors).id}
            required
            error={errors.contact_phone}
          >
            <PhoneInput
              {...controlProps("contact_phone", errors)}
              size="sm"
              value={form.contact_phone}
              onValueChange={(next) => set("contact_phone", next)}
            />
          </ListField>
        </div>
      </ListCard>
    </div>
  );
}
