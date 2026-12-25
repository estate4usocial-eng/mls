"use client";

import { useState } from "react";
import { StudioSelect } from "@/components/studio/StudioSelect";
import { FormDialog } from "@/components/ui/Dialogs";
import { Field, Input } from "@/components/ui/Field";
import { useAddMember } from "@/lib/queries/access";
import type { AccessMember, AccessRole } from "@/lib/studio/access";
import { isReauthCancelled } from "@/lib/studio/reauth";
import type { SecurityViewer } from "./shared";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Add-member dialog. `roles` is already limited to what the viewer may assign
 * (non-owners never see Owner or Manager). An email without an account gets a
 * new account and the password-reset email; an existing account just gains a
 * Studio profile.
 */
export function AddMemberDialog({
  open,
  onClose,
  viewer,
  roles,
  onAdded,
}: {
  open: boolean;
  onClose: () => void;
  viewer: SecurityViewer;
  roles: AccessRole[];
  onAdded: (member: AccessMember, invited: boolean) => void;
}) {
  const add = useAddMember(viewer.id);
  const [email, setEmail] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [role, setRole] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [wasOpen, setWasOpen] = useState(false);

  // Fresh form each time the dialog opens.
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setEmail("");
      setFirstName("");
      setLastName("");
      // No default: picking a role is a deliberate choice.
      setRole("");
      setEmailError(null);
      setError(null);
    }
  }

  const selectedRole = roles.some((item) => item.key === role) ? role : "";
  const description = roles.find((item) => item.key === selectedRole)?.description;

  async function submit() {
    const trimmed = email.trim();
    if (!EMAIL.test(trimmed)) {
      setEmailError("Enter a valid email address.");
      return;
    }
    if (!selectedRole) {
      setError("Choose a role.");
      return;
    }
    setEmailError(null);
    setError(null);
    try {
      const result = await add.mutateAsync({
        email: trimmed,
        first_name: firstName.trim() || undefined,
        last_name: lastName.trim() || undefined,
        role: selectedRole,
      });
      onAdded(result.member, result.invited);
      onClose();
    } catch (caught) {
      // Closing the "confirm it's you" dialog (if the server asks) is a choice, not a failure.
      if (isReauthCancelled(caught)) return;
      setError(caught instanceof Error ? caught.message : "Could not add that person.");
    }
  }

  return (
    <FormDialog
      open={open}
      onClose={onClose}
      title="Add team member"
      description="New emails get an account and an email to set their password. Existing accounts are added straight away."
      primaryLabel="Add to team"
      busy={add.isPending}
      primaryDisabled={add.isPending || !email.trim() || !selectedRole}
      onPrimary={() => void submit()}
      error={error}
      size="sm"
    >
      <Field label="Email" htmlFor="security-add-email" error={emailError} required>
        <Input
          id="security-add-email"
          type="email"
          autoComplete="off"
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            setEmailError(null);
            setError(null);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") void submit();
          }}
          placeholder="name@example.com"
          aria-invalid={emailError ? true : undefined}
          data-autofocus
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="First name" htmlFor="security-add-first">
          <Input id="security-add-first" value={firstName} onChange={(event) => setFirstName(event.target.value)} maxLength={150} />
        </Field>
        <Field label="Last name" htmlFor="security-add-last">
          <Input id="security-add-last" value={lastName} onChange={(event) => setLastName(event.target.value)} maxLength={150} />
        </Field>
      </div>
      <Field label="Role" htmlFor="security-add-role" hint={description || undefined} required>
        <StudioSelect id="security-add-role" value={selectedRole} onChange={(event) => setRole(event.target.value)}>
          <option value="" disabled>
            {roles.length === 0 ? "No roles available" : "Choose a role"}
          </option>
          {roles.map((item) => (
            <option key={item.key} value={item.key}>
              {item.name}
            </option>
          ))}
        </StudioSelect>
      </Field>
    </FormDialog>
  );
}
