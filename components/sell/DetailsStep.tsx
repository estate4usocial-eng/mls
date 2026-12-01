"use client";

import { Field, Input, NumericInput, Select } from "@/components/ui/Field";
import { OptionCardGroup } from "@/components/ui/OptionCard";
import type { SubmitterType } from "@/lib/api/listingSubmissions";
import {
  controlProps,
  OWNERSHIP_TITLES,
  PROPERTY_TYPES,
  SUBMITTER_TYPES,
  type StepProps,
} from "@/components/sell/form";
import { PURPOSE_OPTIONS } from "@/components/sell/purposeOptions";

/** Step 1 — what is being listed and where. */
export function DetailsStep({ form, errors, set }: StepProps) {
  const assignment = form.purpose === "assignment";

  return (
    <div className="space-y-6">
      <div>
        <OptionCardGroup
          name="purpose"
          label="What are you listing?"
          options={PURPOSE_OPTIONS}
          value={form.purpose}
          onChange={(value) => set("purpose", value)}
        />
        {errors.purpose && (
          <p className="mt-1.5 text-caption text-negative" role="alert">
            {errors.purpose}
          </p>
        )}
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <Field label="You are" htmlFor={controlProps("submitter_type", errors).id} required error={errors.submitter_type}>
          <Select
            {...controlProps("submitter_type", errors)}
            value={form.submitter_type}
            onChange={(event) => set("submitter_type", event.target.value as SubmitterType)}
          >
            {SUBMITTER_TYPES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Property type" htmlFor={controlProps("property_type", errors).id} required error={errors.property_type}>
          <Select
            {...controlProps("property_type", errors)}
            value={form.property_type}
            onChange={(event) => set("property_type", event.target.value)}
          >
            <option value="" disabled>
              Choose a type
            </option>
            {PROPERTY_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </Select>
        </Field>

        {assignment && (
          <Field
            label="Ownership / title"
            htmlFor={controlProps("ownership_title", errors).id}
            error={errors.ownership_title}
            hint="e.g. Freehold, Condo/Strata, Leasehold."
          >
            <Select
              {...controlProps("ownership_title", errors)}
              value={form.ownership_title}
              onChange={(event) => set("ownership_title", event.target.value)}
            >
              <option value="">Choose ownership</option>
              {OWNERSHIP_TITLES.map((title) => (
                <option key={title} value={title}>
                  {title}
                </option>
              ))}
            </Select>
          </Field>
        )}

        <Field
          label="Street address"
          htmlFor={controlProps("address_line_1", errors).id}
          required
          error={errors.address_line_1}
          className="md:col-span-2"
        >
          <Input
            {...controlProps("address_line_1", errors)}
            value={form.address_line_1}
            onChange={(event) => set("address_line_1", event.target.value)}
            autoComplete="address-line1"
            placeholder="123 Main Street"
            maxLength={255}
          />
        </Field>
        <Field label="Unit / suite" htmlFor={controlProps("address_line_2", errors).id} error={errors.address_line_2}>
          <Input
            {...controlProps("address_line_2", errors)}
            value={form.address_line_2}
            onChange={(event) => set("address_line_2", event.target.value)}
            autoComplete="address-line2"
            placeholder="Unit 1204"
            maxLength={255}
          />
        </Field>
        <Field label="City" htmlFor={controlProps("city", errors).id} required error={errors.city}>
          <Input
            {...controlProps("city", errors)}
            value={form.city}
            onChange={(event) => set("city", event.target.value)}
            autoComplete="address-level2"
            placeholder="Toronto"
            maxLength={120}
          />
        </Field>
        <Field
          label="Postal code"
          htmlFor={controlProps("postal_code", errors).id}
          error={errors.postal_code}
          hint="Full code, e.g. L7A 3K9."
        >
          <Input
            {...controlProps("postal_code", errors)}
            value={form.postal_code}
            onChange={(event) => set("postal_code", event.target.value.toUpperCase())}
            autoComplete="postal-code"
            placeholder="L7A 3K9"
            maxLength={7}
          />
        </Field>
        <Field label="Interior area (sq ft)" htmlFor={controlProps("interior_area_sqft", errors).id} error={errors.interior_area_sqft}>
          <NumericInput
            {...controlProps("interior_area_sqft", errors)}
            value={form.interior_area_sqft}
            onChange={(event) => set("interior_area_sqft", event.target.value)}
            min={0}
            max={100000}
          />
        </Field>
        <Field label="Bedrooms" htmlFor={controlProps("bedrooms", errors).id} error={errors.bedrooms}>
          <NumericInput
            {...controlProps("bedrooms", errors)}
            decimals={1}
            value={form.bedrooms}
            onChange={(event) => set("bedrooms", event.target.value)}
            min={0}
            max={99}
          />
        </Field>
        <Field label="Bathrooms" htmlFor={controlProps("bathrooms", errors).id} error={errors.bathrooms}>
          <NumericInput
            {...controlProps("bathrooms", errors)}
            decimals={1}
            value={form.bathrooms}
            onChange={(event) => set("bathrooms", event.target.value)}
            min={0}
            max={99}
          />
        </Field>

        {assignment && (
          <>
            <Field label="Storeys" htmlFor={controlProps("storeys", errors).id} error={errors.storeys}>
              <NumericInput
                {...controlProps("storeys", errors)}
                value={form.storeys}
                onChange={(event) => set("storeys", event.target.value)}
                min={0}
                max={99}
              />
            </Field>
            <Field
              label="Floors"
              htmlFor={controlProps("floors", errors).id}
              error={errors.floors}
              hint="e.g. 12, or 12–14 for a multi-level unit."
            >
              <Input
                {...controlProps("floors", errors)}
                value={form.floors}
                onChange={(event) => set("floors", event.target.value)}
                placeholder="12"
                maxLength={80}
              />
            </Field>
            <Field label="Parking" htmlFor={controlProps("parking", errors).id} error={errors.parking}>
              <Input
                {...controlProps("parking", errors)}
                value={form.parking}
                onChange={(event) => set("parking", event.target.value)}
                placeholder="e.g. 1 owned, 1 visitor"
                maxLength={120}
              />
            </Field>
            <Field label="Locker" htmlFor={controlProps("locker", errors).id} error={errors.locker}>
              <Input
                {...controlProps("locker", errors)}
                value={form.locker}
                onChange={(event) => set("locker", event.target.value)}
                placeholder="e.g. Yes — Level P2"
                maxLength={120}
              />
            </Field>
            <Field
              label="Maintenance fees"
              htmlFor={controlProps("maintenance_fees", errors).id}
              error={errors.maintenance_fees}
              hint="Monthly, if known."
            >
              <NumericInput
                {...controlProps("maintenance_fees", errors)}
                decimals={2}
                value={form.maintenance_fees}
                onChange={(event) => set("maintenance_fees", event.target.value)}
                placeholder="$"
              />
            </Field>
          </>
        )}
      </div>

      {assignment && <AssignmentFields form={form} errors={errors} set={set} />}
    </div>
  );
}

/** Pre-construction contract details — required by the backend for assignments. */
function AssignmentFields({ form, errors, set }: StepProps) {
  const money = (
    key: "original_purchase_price" | "deposit_paid" | "assignment_fee",
    label: string,
    required = false,
    hint?: string,
  ) => (
    <Field label={label} htmlFor={controlProps(key, errors).id} required={required} error={errors[key]} hint={hint}>
      <NumericInput
        {...controlProps(key, errors)}
        decimals={2}
        value={form[key]}
        onChange={(event) => set(key, event.target.value)}
        placeholder="$"
      />
    </Field>
  );

  return (
    <fieldset className="rounded-surface border border-line bg-surface-alt p-5">
      <legend className="px-1 text-small font-semibold text-ink">Assignment details</legend>
      <p className="mb-4 text-caption text-ink-muted">
        Purchase price, deposit and fee are shared with our review team only — they are never
        shown publicly.
      </p>
      <div className="grid gap-5 md:grid-cols-2">
        <Field label="Project name" htmlFor={controlProps("project_name", errors).id} required error={errors.project_name}>
          <Input
            {...controlProps("project_name", errors)}
            value={form.project_name}
            onChange={(event) => set("project_name", event.target.value)}
            placeholder="e.g. The Pinnacle Condos"
            maxLength={200}
          />
        </Field>
        <Field label="Builder" htmlFor={controlProps("builder_name", errors).id} required error={errors.builder_name}>
          <Input
            {...controlProps("builder_name", errors)}
            value={form.builder_name}
            onChange={(event) => set("builder_name", event.target.value)}
            maxLength={200}
          />
        </Field>
        <Field
          label="Date of agreement"
          htmlFor={controlProps("agreement_date", errors).id}
          error={errors.agreement_date}
          hint="When the original purchase agreement was signed."
        >
          <Input
            {...controlProps("agreement_date", errors)}
            type="date"
            value={form.agreement_date}
            onChange={(event) => set("agreement_date", event.target.value)}
          />
        </Field>
        <Field label="Expected occupancy" htmlFor={controlProps("occupancy_date", errors).id} required error={errors.occupancy_date}>
          <Input
            {...controlProps("occupancy_date", errors)}
            type="date"
            value={form.occupancy_date}
            onChange={(event) => set("occupancy_date", event.target.value)}
          />
        </Field>
        {money("original_purchase_price", "Original purchase price", true)}
        {money("deposit_paid", "Deposit paid to date")}
        {money("assignment_fee", "Assignment fee", false, "The builder's fee to approve the transfer, if known.")}
      </div>
    </fieldset>
  );
}
