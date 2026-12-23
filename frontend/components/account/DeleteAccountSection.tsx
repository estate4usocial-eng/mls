"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/components/providers/AuthProvider";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { SettingsFooter, SettingsSection } from "@/components/account/SettingsSection";
import { deleteAccountRequest } from "@/lib/queries/auth";
import { HttpError } from "@/lib/queries/fetcher";
import { toast } from "@/lib/ui/toast";

const GRACE_DAYS = 30;

function formatDay(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("en-CA", { month: "long", day: "numeric", year: "numeric" });
}

/**
 * Self-service account deletion (backend `account/delete/`).
 *
 * The account closes at once and is erased after 30 days; signing in before
 * then restores it, which is how "deactivate" is offered without a second
 * button. The user types their email to confirm rather than a password, so
 * Google / Facebook accounts without one can delete themselves too.
 * Team accounts (Studio) are removed by an admin: they see why, not the button.
 */
export function DeleteAccountSection() {
  const { user, signOut } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);

  const remove = useMutation({
    mutationFn: deleteAccountRequest,
    onSuccess: async (data) => {
      const day = formatDay(data.purgeAfter);
      setOpen(false);
      await signOut();
      queryClient.clear();
      toast.success(
        "Your account has been deleted.",
        day
          ? `Changed your mind? Sign in before ${day} to restore it.`
          : `Changed your mind? Sign in within ${GRACE_DAYS} days to restore it.`,
      );
      router.replace("/");
    },
    onError: (err) => {
      setError(err instanceof HttpError ? err.message : "Could not delete your account.");
    },
  });

  if (!user) return null;
  // Team accounts are removed by an admin; the backend refuses them too.
  const teamAccount = user.canUseStudio || user.isStaff;

  const matches = confirm.trim().toLowerCase() === user.email.toLowerCase();

  function close() {
    if (remove.isPending) return;
    setOpen(false);
    setConfirm("");
    setError(null);
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!matches) {
      setError("Type your account email exactly to confirm.");
      return;
    }
    setError(null);
    remove.mutate(confirm.trim());
  }

  return (
    <SettingsSection
      id="delete-account"
      tone="danger"
      title="Delete account"
      description={`Your saved homes, saved searches and alerts are erased ${GRACE_DAYS} days after you delete your account. Sign in before then to cancel.`}
    >
      <div aria-hidden="true" className="h-5 sm:h-6" />
      <SettingsFooter
        tone="danger"
        status={
          teamAccount
            ? "This is a team account. An admin can remove it from the Studio."
            : "Want fewer emails instead? Turn off notifications above."
        }
      >
        {!teamAccount && (
          <Button
            type="button"
            variant="danger"
            size="sm"
            className="px-4 text-small"
            onClick={() => setOpen(true)}
          >
            Delete account
          </Button>
        )}
      </SettingsFooter>

      <Modal
        open={open}
        onClose={close}
        size="sm"
        title="Delete your account?"
        description={`You'll be signed out on every device. Your account is erased for good after ${GRACE_DAYS} days unless you sign in again.`}
      >
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <Field
            label={`Type ${user.email} to confirm`}
            htmlFor="delete-account-confirm"
            error={error ?? undefined}
          >
            <Input
              id="delete-account-confirm"
              type="email"
              autoComplete="off"
              spellCheck={false}
              value={confirm}
              onChange={(event) => {
                setConfirm(event.target.value);
                if (error) setError(null);
              }}
              aria-invalid={error ? true : undefined}
              data-autofocus
            />
          </Field>
          <div className="flex justify-end gap-3">
            <Button type="button" variant="secondary" onClick={close} disabled={remove.isPending}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="danger"
              loading={remove.isPending}
              disabled={!matches || remove.isPending}
            >
              Delete account
            </Button>
          </div>
        </form>
      </Modal>
    </SettingsSection>
  );
}
