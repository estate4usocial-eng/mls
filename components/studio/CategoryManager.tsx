"use client";

import { useState } from "react";
import { Check, Pencil, Trash2, X } from "lucide-react";
import { StudioButton } from "@/components/studio/StudioButton";
import { useStudioFeedback } from "@/components/studio/StudioFeedbackProvider";
import { Card } from "@/components/studio/ui/Card";
import type { BlogCategory } from "@/lib/api/blog";
import { fetchJson } from "@/lib/queries/fetcher";

const INPUT =
  "h-9 w-full min-w-0 rounded-lg border border-studio-input bg-white px-3 text-small text-studio-ink outline-none focus:border-studio-ink-soft";

function postsLabel(count: number | null) {
  if (count == null) return "";
  return count === 1 ? "1 post" : `${count.toLocaleString("en-CA")} posts`;
}

/**
 * Rename or delete blog categories. A rename fixes the category everywhere at
 * once: posts point at the category, not its name, and the backend rewrites
 * the URL slug from the new name while old /blog?category= links redirect.
 * Delete shows only with `blog.delete`.
 */
export function CategoryManager({
  initial,
  canEdit = true,
  canDelete = true,
}: {
  initial: BlogCategory[];
  /** blog.edit: Rename shows only with it. */
  canEdit?: boolean;
  canDelete?: boolean;
}) {
  const { toast, confirm } = useStudioFeedback();
  const [rows, setRows] = useState(initial);
  const [editing, setEditing] = useState<number | null>(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<number | null>(null);

  function startEdit(row: BlogCategory) {
    setEditing(row.id);
    setDraft(row.name);
    setError(null);
  }

  async function save(row: BlogCategory) {
    const name = draft.trim().replace(/\s+/g, " ");
    if (!name) {
      setError("A category name is required.");
      return;
    }
    if (name === row.name) {
      setEditing(null);
      return;
    }
    setBusy(row.id);
    setError(null);
    try {
      const data = await fetchJson<{ category: BlogCategory }>(
        `/api/studio/categories/${encodeURIComponent(row.slug)}`,
        { method: "PATCH", body: { name }, fallback: "Could not rename that category." },
      );
      const updated = { ...data.category, postCount: data.category.postCount ?? row.postCount };
      setRows((current) =>
        current.map((item) => (item.id === row.id ? updated : item)).sort((a, b) => a.name.localeCompare(b.name)),
      );
      setEditing(null);
      toast(`Renamed to “${updated.name}”. Posts and links now use it.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not rename that category.");
    } finally {
      setBusy(null);
    }
  }

  async function remove(row: BlogCategory) {
    const posts = row.postCount ?? 0;
    const accepted = await confirm({
      title: `Delete “${row.name}”?`,
      message:
        posts > 0
          ? `${postsLabel(posts)} will stay published with no category. This can't be undone.`
          : "This can't be undone.",
      destructive: true,
      confirmLabel: "Delete category",
    });
    if (!accepted) return;
    setBusy(row.id);
    try {
      await fetchJson<unknown>(`/api/studio/categories/${encodeURIComponent(row.slug)}`, {
        method: "DELETE",
        fallback: "Could not delete that category.",
      });
      setRows((current) => current.filter((item) => item.id !== row.id));
      toast(`Deleted “${row.name}”.`);
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : "Could not delete that category.", { error: true });
    } finally {
      setBusy(null);
    }
  }

  if (rows.length === 0) {
    return (
      <Card>
        <p className="text-small text-studio-muted">
          No categories yet. Add one from a post&apos;s Category field.
        </p>
      </Card>
    );
  }

  return (
    <Card padded={false}>
      <ul className="divide-y divide-studio-line">
        {rows.map((row) => {
          const isEditing = editing === row.id;
          const inputId = `category-${row.id}`;
          return (
            <li key={row.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-4 sm:px-6">
              <div className="min-w-0 flex-1">
                {isEditing ? (
                  <form
                    className="flex items-center gap-2"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void save(row);
                    }}
                  >
                    <label htmlFor={inputId} className="sr-only">
                      Category name
                    </label>
                    <input
                      id={inputId}
                      className={INPUT}
                      value={draft}
                      maxLength={100}
                      autoFocus
                      onChange={(event) => setDraft(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Escape") setEditing(null);
                      }}
                    />
                    <StudioButton type="submit" size="sm" disabled={busy === row.id}>
                      <Check className="h-4 w-4" aria-hidden />
                      {busy === row.id ? "Saving…" : "Save"}
                    </StudioButton>
                    <StudioButton type="button" variant="ghost" size="sm" onClick={() => setEditing(null)}>
                      <X className="h-4 w-4" aria-hidden />
                      <span className="sr-only">Cancel</span>
                    </StudioButton>
                  </form>
                ) : (
                  <p className="truncate text-small font-semibold text-studio-ink">{row.name}</p>
                )}
                {isEditing && error ? (
                  <p role="alert" className="mt-1 text-caption text-studio-danger">
                    {error}
                  </p>
                ) : (
                  <p className="mt-0.5 truncate text-caption text-studio-muted">
                    /blog?category={row.slug}
                    {row.postCount != null ? ` · ${postsLabel(row.postCount)}` : ""}
                  </p>
                )}
              </div>
              {!isEditing && (canEdit || canDelete) && (
                <div className="flex shrink-0 gap-2">
                  {canEdit ? (
                    <StudioButton variant="secondary" size="sm" onClick={() => startEdit(row)} disabled={busy !== null}>
                      <Pencil className="h-4 w-4" aria-hidden />
                      Rename
                    </StudioButton>
                  ) : null}
                  {canDelete ? (
                    <StudioButton
                      variant="danger-outline"
                      size="sm"
                      onClick={() => void remove(row)}
                      disabled={busy !== null}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden />
                      Delete
                    </StudioButton>
                  ) : null}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
