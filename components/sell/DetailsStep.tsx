"use client";

import { Input, NumericInput, Select, Textarea } from "@/components/ui/Field";
import { OptionCardGroup } from "@/components/ui/OptionCard";
import { getFilterSchema } from "@/lib/api/properties";
import type { SubmitterType } from "@/lib/api/listingSubmissions";
import { useMlsQuery } from "@/lib/queries/useMlsQuery";
import { PRECON_OWNERSHIP_VALUES } from "@/lib/precon/stages";
import { DEFAULT_FILTER_SCHEMA, type FilterSchema } from "@/lib/search/filterSchema";
import {
  controlProps,
  isCondoApartment,
  PROPERTY_TYPES,
  SUBMITTER_TYPES,
  type StepProps,
} from "@/components/sell/form";
import { ListCard, ListField } from "@/components/sell/ListField";
import { PURPOSE_OPTIONS } from "@/components/sell/purposeOptions";
import { sectionAnchor, sectionNumber } from "@/components/sell/sections";

const SUBMITTER_OPTIONS = SUBMITTER_TYPES.map((option) => ({
  value: option.value,
  title: option.label,
}));

/** Property details — stacked card layout matching /home-evaluation. */
export function DetailsStep({ form, errors, set }: StepProps) {
  const assignment = form.purpose === "assignment";
  // Condo apartments: floor, parking and locker. Other homes: storeys, garage and parking.
  const condo = isCondoApartment(form.property_type);
  const { data: schema = DEFAULT_FILTER_SCHEMA } = useMlsQuery<FilterSchema>(
    ["listings", "filter-schema"],
    () => getFilterSchema(),
    DEFAULT_FILTER_SCHEMA,
  );
  const propertyTypes = assignment
    ? (schema.option_sets.assignment_property_types.length
        ? schema.option_sets.assignment_property_types
        : PROPERTY_TYPES)
    : PROPERTY_TYPES;
  const propertyTypeList =
    form.property_type && !propertyTypes.includes(form.property_type)
      ? [form.property_type, ...propertyTypes]
      : propertyTypes;

  return (
    <div className="space-y-4">
      <ListCard
        id={sectionAnchor("basics")}
        step={sectionNumber("basics", form)}
        title="Listing basics"
        description={assignment ? "Who is submitting this assignment." : "What you're listing and who is submitting it."}
      >
        {/* Assignments are the only new listing type; older sale or rent drafts keep the choice. */}
        {!assignment && (
          <div>
            <OptionCardGroup
              name="purpose"
              label="What are you listing?"
              options={PURPOSE_OPTIONS}
              value={form.purpose}
              onChange={(value) => set("purpose", value)}
            />
            {errors.purpose && (
              <p className="mt-1.5 h-5 text-caption text-negative" role="alert">
                {errors.purpose}
              </p>
            )}
          </div>
        )}

        <div>
          <OptionCardGroup
            name="submitter_type"
            label="You are"
            options={SUBMITTER_OPTIONS}
            value={form.submitter_type}
            onChange={(value) => set("submitter_type", value as SubmitterType)}
          />
          {errors.submitter_type && (
            <p className="mt-1.5 h-5 text-caption text-negative" role="alert">
              {errors.submitter_type}
            </p>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <ListField
            label="Property type"
            htmlFor={controlProps("property_type", errors).id}
            required
            error={errors.property_type}
          >
            <Select
              {...controlProps("property_type", errors)}
              size="sm"
              value={form.property_type}
              onChange={(event) => set("property_type", event.target.value)}
            >
              <option value="" disabled>
                Choose a type
              </option>
              {propertyTypeList.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </Select>
          </ListField>
          {assignment ? (
            <ListField label="Ownership" htmlFor={controlProps("ownership_title", errors).id} error={errors.ownership_title}>
              <Select
                {...controlProps("ownership_title", errors)}
                size="sm"
                value={form.ownership_title}
                onChange={(event) => set("ownership_title", event.target.value)}
              >
                <option value="">Not specified</option>
                {/* A value saved earlier that is not in the list stays selectable. */}
                {form.ownership_title && !(PRECON_OWNERSHIP_VALUES as readonly string[]).includes(form.ownership_title) ? (
                  <option value={form.ownership_title}>{form.ownership_title}</option>
                ) : null}
                {PRECON_OWNERSHIP_VALUES.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </Select>
            </ListField>
          ) : null}
        </div>
      </ListCard>

      <ListCard
        id={sectionAnchor("address")}
        step={sectionNumber("address", form)}
        title="Address"
        description="Where the property is located."
      >
        <ListField
          label="Street address"
          htmlFor={controlProps("address_line_1", errors).id}
          required
          error={errors.address_line_1}
        >
          <Input
            {...controlProps("address_line_1", errors)}
            size="sm"
            value={form.address_line_1}
            onChange={(event) => set("address_line_1", event.target.value)}
            autoComplete="address-line1"
            placeholder="123 Main Street"
            maxLength={255}
          />
        </ListField>
        <div className="grid gap-3 sm:grid-cols-3">
          <ListField
            label="Unit / suite"
            htmlFor={controlProps("address_line_2", errors).id}
            error={errors.address_line_2}
          >
            <Input
              {...controlProps("address_line_2", errors)}
              size="sm"
              value={form.address_line_2}
              onChange={(event) => set("address_line_2", event.target.value)}
              autoComplete="address-line2"
              placeholder="Unit 1204"
              maxLength={255}
            />
          </ListField>
          <ListField
            label="City"
            htmlFor={controlProps("city", errors).id}
            required
            error={errors.city}
          >
            <Input
              {...controlProps("city", errors)}
              size="sm"
              value={form.city}
              onChange={(event) => set("city", event.target.value)}
              autoComplete="address-level2"
              placeholder="Toronto"
              maxLength={120}
            />
          </ListField>
          <ListField
            label="Postal code"
            htmlFor={controlProps("postal_code", errors).id}
            required
            error={errors.postal_code}
            hint="e.g. L7A 3K9"
          >
            <Input
              {...controlProps("postal_code", errors)}
              size="sm"
              value={form.postal_code}
              onChange={(event) => set("postal_code", event.target.value.toUpperCase())}
              autoComplete="postal-code"
              placeholder="L7A 3K9"
              maxLength={7}
            />
          </ListField>
        </div>
      </ListCard>

      <ListCard
        id={sectionAnchor("size")}
        step={sectionNumber("size", form)}
        title="Size & rooms"
        description="Confirm the key attributes."
      >
        <div className={`grid gap-3 sm:grid-cols-2 ${assignment ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
          <ListField
            label="Interior size (sq ft)"
            htmlFor={controlProps("interior_area_sqft", errors).id}
            required
            error={errors.interior_area_sqft}
          >
            <NumericInput
              {...controlProps("interior_area_sqft", errors)}
              size="sm"
              value={form.interior_area_sqft}
              onChange={(event) => set("interior_area_sqft", event.target.value)}
              min={0}
              max={100000}
            />
          </ListField>
          <ListField
            label="Bedrooms"
            htmlFor={controlProps("bedrooms", errors).id}
            required
            error={errors.bedrooms}
          >
            <NumericInput
              {...controlProps("bedrooms", errors)}
              size="sm"
              decimals={1}
              value={form.bedrooms}
              onChange={(event) => set("bedrooms", event.target.value)}
              min={0}
              max={99}
            />
          </ListField>
          <ListField
            label="Bathrooms"
            htmlFor={controlProps("bathrooms", errors).id}
            required
            error={errors.bathrooms}
          >
            <NumericInput
              {...controlProps("bathrooms", errors)}
              size="sm"
              decimals={1}
              value={form.bathrooms}
              onChange={(event) => set("bathrooms", event.target.value)}
              min={0}
              max={99}
            />
          </ListField>
          {assignment && condo ? (
            <ListField
              label="Floor"
              htmlFor={controlProps("floors", errors).id}
              required
              error={errors.floors}
              hint="The floor the unit is on."
            >
              <Input
                {...controlProps("floors", errors)}
                size="sm"
                value={form.floors}
                onChange={(event) => set("floors", event.target.value)}
                placeholder="12"
                maxLength={80}
              />
            </ListField>
          ) : assignment ? (
            <ListField
              label="Storeys"
              htmlFor={controlProps("storeys", errors).id}
              error={errors.storeys}
              hint="Levels in the home, e.g. 2."
            >
              <NumericInput
                {...controlProps("storeys", errors)}
                size="sm"
                value={form.storeys}
                onChange={(event) => set("storeys", event.target.value)}
                min={0}
                max={99}
              />
            </ListField>
          ) : null}
        </div>

        {assignment && (
          <>
            <div className="grid gap-3 border-t border-line pt-4 sm:grid-cols-3">
              {condo ? null : (
                <ListField label="Garage" htmlFor={controlProps("garage", errors).id} error={errors.garage}>
                  <Input
                    {...controlProps("garage", errors)}
                    size="sm"
                    value={form.garage}
                    onChange={(event) => set("garage", event.target.value)}
                    placeholder="1-car attached"
                    maxLength={120}
                  />
                </ListField>
              )}
              <ListField label="Parking" htmlFor={controlProps("parking", errors).id} error={errors.parking}>
                <Input
                  {...controlProps("parking", errors)}
                  size="sm"
                  value={form.parking}
                  onChange={(event) => set("parking", event.target.value)}
                  placeholder={condo ? "1 owned" : "2 driveway"}
                  maxLength={120}
                />
              </ListField>
              {condo ? (
                <ListField label="Locker" htmlFor={controlProps("locker", errors).id} required error={errors.locker}>
                  <Input
                    {...controlProps("locker", errors)}
                    size="sm"
                    value={form.locker}
                    onChange={(event) => set("locker", event.target.value)}
                    placeholder="Yes — P2, or None"
                    maxLength={120}
                  />
                </ListField>
              ) : null}
              <ListField
                label="Maintenance fees"
                htmlFor={controlProps("maintenance_fees", errors).id}
                error={errors.maintenance_fees}
                hint="Per month."
              >
                <NumericInput
                  {...controlProps("maintenance_fees", errors)}
                  size="sm"
                  decimals={2}
                  value={form.maintenance_fees}
                  onChange={(event) => set("maintenance_fees", event.target.value)}
                  placeholder="$"
                />
              </ListField>
            </div>
          </>
        )}
      </ListCard>

      {assignment && <AssignmentFields form={form} errors={errors} set={set} />}
      {assignment && <HighlightsFields form={form} errors={errors} set={set} />}
    </div>
  );
}

function AssignmentFields({ form, errors, set }: StepProps) {
  return (
    <ListCard
      id={sectionAnchor("contract")}
      step={sectionNumber("contract", form)}
      title="Assignment contract"
      description="Pre-construction purchase details for review."
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <ListField
          label="Project name"
          htmlFor={controlProps("project_name", errors).id}
          required
          error={errors.project_name}
        >
          <Input
            {...controlProps("project_name", errors)}
            size="sm"
            value={form.project_name}
            onChange={(event) => set("project_name", event.target.value)}
            placeholder="e.g. The Pinnacle Condos"
            maxLength={200}
          />
        </ListField>
        <ListField
          label="Builder"
          htmlFor={controlProps("builder_name", errors).id}
          required
          error={errors.builder_name}
        >
          <Input
            {...controlProps("builder_name", errors)}
            size="sm"
            value={form.builder_name}
            onChange={(event) => set("builder_name", event.target.value)}
            maxLength={200}
          />
        </ListField>
        <ListField
          label="Agreement date"
          htmlFor={controlProps("agreement_date", errors).id}
          required
          error={errors.agreement_date}
        >
          <Input
            {...controlProps("agreement_date", errors)}
            size="sm"
            type="date"
            value={form.agreement_date}
            onChange={(event) => set("agreement_date", event.target.value)}
          />
        </ListField>
        <ListField
          label="Occupancy"
          htmlFor={controlProps("occupancy_date", errors).id}
          required
          error={errors.occupancy_date}
        >
          <Input
            {...controlProps("occupancy_date", errors)}
            size="sm"
            type="date"
            value={form.occupancy_date}
            onChange={(event) => set("occupancy_date", event.target.value)}
          />
        </ListField>
      </div>
      <p className="border-t border-line pt-4 text-caption text-ink-muted">
        Deposit paid, assignment fee and signing amount appear on your public listing. The original price
        stays private.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <ListField
          label="Original price"
          htmlFor={controlProps("original_purchase_price", errors).id}
          required
          error={errors.original_purchase_price}
        >
          <NumericInput
            {...controlProps("original_purchase_price", errors)}
            size="sm"
            decimals={2}
            value={form.original_purchase_price}
            onChange={(event) => set("original_purchase_price", event.target.value)}
            placeholder="$"
          />
        </ListField>
        <ListField
          label="Deposit paid"
          htmlFor={controlProps("deposit_paid", errors).id}
          required
          error={errors.deposit_paid}
        >
          <NumericInput
            {...controlProps("deposit_paid", errors)}
            size="sm"
            decimals={2}
            value={form.deposit_paid}
            onChange={(event) => set("deposit_paid", event.target.value)}
            placeholder="$"
          />
        </ListField>
        <ListField
          label="Assignment fee"
          htmlFor={controlProps("assignment_fee", errors).id}
          error={errors.assignment_fee}
        >
          <NumericInput
            {...controlProps("assignment_fee", errors)}
            size="sm"
            decimals={2}
            value={form.assignment_fee}
            onChange={(event) => set("assignment_fee", event.target.value)}
            placeholder="$"
          />
        </ListField>
        <ListField
          label="Signing amount"
          htmlFor={controlProps("signing_amount", errors).id}
          error={errors.signing_amount}
          hint="Due from the buyer when the assignment is signed."
        >
          <NumericInput
            {...controlProps("signing_amount", errors)}
            size="sm"
            decimals={2}
            value={form.signing_amount}
            onChange={(event) => set("signing_amount", event.target.value)}
            placeholder="$"
          />
        </ListField>
      </div>
    </ListCard>
  );
}

/** Incentives, amenities and key features: one per line, shown as lists on the assignment page. */
function HighlightsFields({ form, errors, set }: StepProps) {
  const fields = [
    {
      key: "incentives" as const,
      label: "Incentives",
      hint: "Builder incentives that come with this unit, one per line.",
      placeholder: "Free upgrades worth $20,000\nCapped development levies",
    },
    {
      key: "amenities" as const,
      label: "Amenities",
      hint: "Building and community amenities, one per line.",
      placeholder: "Rooftop terrace\nFitness centre\nSteps to GO station",
    },
    {
      key: "key_features" as const,
      label: "Key features & finishes",
      hint: "What stands out inside the home, one per line.",
      placeholder: "9' ceilings\nQuartz countertops\nHardwood throughout",
    },
  ];
  return (
    <ListCard
      id={sectionAnchor("highlights")}
      step={sectionNumber("highlights", form)}
      title="Incentives, amenities & features"
      description="Shown as lists on your assignment page. Leave a box empty if there is nothing to add."
    >
      <div className="grid gap-3 lg:grid-cols-3">
        {fields.map((field) => (
          <ListField
            key={field.key}
            label={field.label}
            htmlFor={controlProps(field.key, errors).id}
            error={errors[field.key]}
            hint={field.hint}
          >
            <Textarea
              {...controlProps(field.key, errors)}
              size="sm"
              rows={5}
              value={form[field.key]}
              onChange={(event) => set(field.key, event.target.value)}
              placeholder={field.placeholder}
              maxLength={6000}
            />
          </ListField>
        ))}
      </div>
    </ListCard>
  );
}
