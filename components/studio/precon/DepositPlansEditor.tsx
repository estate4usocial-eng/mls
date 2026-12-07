"use client";

import { useId, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { StudioButton } from "@/components/studio/StudioButton";
import { StudioSelect } from "@/components/studio/StudioSelect";
import { Input } from "@/components/ui/Field";
import {
  MAX_DEPOSIT_PLANS,
  MAX_INSTALLMENTS,
  depositTotalPercent,
  emptyInstallment,
  type DepositInstallment,
  type DepositPlan,
} from "@/lib/precon/form";

const COLUMNS: Array<{ key: keyof DepositInstallment; label: string; placeholder: string; numeric?: boolean }> = [
  { key: "milestone", label: "Milestone", placeholder: "On signing" },
  { key: "timing", label: "When", placeholder: "30 days" },
  { key: "percentage", label: "%", placeholder: "5", numeric: true },
  { key: "amount", label: "Amount ($)", placeholder: "10,000", numeric: true },
];

/**
 * Section 04: any number of deposit schedules, each titled with a home type
 * (or a custom name such as "All homes"). Stored as `deposit_plans_json`.
 */
export function DepositPlansEditor({
  plans,
  homeTypeNames,
  onChange,
  error,
}: {
  plans: DepositPlan[];
  homeTypeNames: string[];
  onChange: (next: DepositPlan[]) => void;
  error?: string;
}) {
  const id = useId();
  const [newTitle, setNewTitle] = useState("");
  const full = plans.length >= MAX_DEPOSIT_PLANS;
  const unused = homeTypeNames.filter((name) => !plans.some((p) => p.title.trim().toLowerCase() === name.toLowerCase()));

  const update = (index: number, next: DepositPlan) => onChange(plans.map((p, i) => (i === index ? next : p)));
  const add = (title: string) =>
    onChange([...plans, { title, installments: [emptyInstallment(), emptyInstallment()] }]);

  return (
    <div className="space-y-4">
      {error ? (
        <p className="rounded-lg border border-studio-danger-line bg-studio-danger-soft px-3 py-2 text-caption text-studio-danger" role="alert">
          {error}
        </p>
      ) : null}

      {plans.length === 0 ? (
        <p className="rounded-[10px] border border-dashed border-studio-input px-4 py-6 text-center text-caption text-studio-muted">
          No deposit structures yet. Add one for all homes, or one per home type.
        </p>
      ) : null}

      {plans.map((plan, index) => {
        const total = depositTotalPercent(plan);
        return (
          <fieldset key={index} className="rounded-[12px] border border-studio-line bg-white p-4">
            <legend className="sr-only">Deposit structure {index + 1}</legend>
            <div className="flex flex-wrap items-end gap-3">
              <label className="min-w-0 flex-1 text-small font-medium text-studio-ink">
                Applies to
                <Input
                  className="mt-1"
                  value={plan.title}
                  maxLength={120}
                  placeholder="e.g. All homes or 36' Detached Homes"
                  onChange={(e) => update(index, { ...plan, title: e.target.value })}
                />
              </label>
              <span className="pb-2 text-caption tabular-nums text-studio-muted">
                {total > 0 ? `Total ${Number(total.toFixed(2))}%` : null}
              </span>
              <StudioButton variant="danger-outline" size="sm" onClick={() => onChange(plans.filter((_, i) => i !== index))}>
                <Trash2 className="h-3.5 w-3.5" aria-hidden />
                Remove
              </StudioButton>
            </div>

            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[34rem] border-separate border-spacing-y-1.5 text-left">
                <thead>
                  <tr className="text-caption text-studio-muted">
                    <th scope="col" className="w-8 font-medium">#</th>
                    {COLUMNS.map((c) => (
                      <th key={c.key} scope="col" className="px-1 font-medium">
                        {c.label}
                      </th>
                    ))}
                    <th scope="col" className="w-10">
                      <span className="sr-only">Remove</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {plan.installments.map((row, r) => (
                    <tr key={r}>
                      <td className="text-caption tabular-nums text-studio-muted">{r + 1}</td>
                      {COLUMNS.map((c) => (
                        <td key={c.key} className="px-1">
                          <Input
                            aria-label={`${plan.title || `Structure ${index + 1}`} payment ${r + 1} ${c.label}`}
                            value={row[c.key]}
                            inputMode={c.numeric ? "decimal" : undefined}
                            placeholder={c.placeholder}
                            className="h-9"
                            onChange={(e) =>
                              update(index, {
                                ...plan,
                                installments: plan.installments.map((x, i) => (i === r ? { ...x, [c.key]: e.target.value } : x)),
                              })
                            }
                          />
                        </td>
                      ))}
                      <td>
                        <button
                          type="button"
                          aria-label={`Remove payment ${r + 1}`}
                          onClick={() => update(index, { ...plan, installments: plan.installments.filter((_, i) => i !== r) })}
                          className="grid h-9 w-9 place-items-center rounded-lg text-studio-muted hover:bg-studio-danger-soft hover:text-studio-danger"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <StudioButton
              size="sm"
              variant="ghost"
              className="mt-1"
              disabled={plan.installments.length >= MAX_INSTALLMENTS}
              onClick={() => update(index, { ...plan, installments: [...plan.installments, emptyInstallment()] })}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden />
              Add payment
            </StudioButton>
          </fieldset>
        );
      })}

      <div className="flex flex-wrap items-center gap-2">
        {unused.length ? (
          <>
            <label htmlFor={`${id}-for`} className="sr-only">
              Home type for the new deposit structure
            </label>
            <StudioSelect id={`${id}-for`} value={newTitle} onChange={(e) => setNewTitle(e.target.value)} className="w-auto">
              <option value="">All homes</option>
              {unused.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </StudioSelect>
          </>
        ) : null}
        <StudioButton
          variant="secondary"
          size="sm"
          disabled={full}
          onClick={() => {
            add(newTitle || (plans.length ? "" : "All homes"));
            setNewTitle("");
          }}
        >
          <Plus className="h-3.5 w-3.5" aria-hidden />
          Add deposit structure
        </StudioButton>
        {unused.length > 1 && !full ? (
          <StudioButton
            variant="ghost"
            size="sm"
            onClick={() =>
              onChange([
                ...plans,
                ...unused.slice(0, MAX_DEPOSIT_PLANS - plans.length).map((title) => ({
                  title,
                  installments: [emptyInstallment(), emptyInstallment()],
                })),
              ])
            }
          >
            Add one for each home type
          </StudioButton>
        ) : null}
      </div>
    </div>
  );
}
