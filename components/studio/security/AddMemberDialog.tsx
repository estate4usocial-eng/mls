"use client";

import { useState } from "react";
import { FormDialog } from "@/components/ui/Dialogs";
import { Field, Input } from "@/components/ui/Field";
import { useAddMember } from "@/lib/queries/access";
import type { AccessMember, AccessRole } from "@/lib/studio/access";
import { isReauthCancelled } from "@/lib/studio/reauth";
import { RolePicker, type SecurityViewer } from "./shared";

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
      title="Add a team member"
      description="They'll be able to sign in to the Studio with the role you choose. If they don't have an account yet, we'll email them a link to set a password."
      primaryLabel="Add to team"
      busy={add.isPending}
      primaryDisabled={add.isPending || !email.trim() || !selectedRole}
      onPrimary={() => void submit()}
      error={error}
      size="md"
    >
      <Field label="Email address" htmlFor="security-add-email" error={emailError} required>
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
        <Field label="First name (optional)" htmlFor="security-add-first">
          <Input id="security-add-first" value={firstName} onChange={(event) => setFirstName(event.target.value)} maxLength={150} />
        </Field>
        <Field label="Last name (optional)" htmlFor="security-add-last">
          <Input id="security-add-last" value={lastName} onChange={(event) => setLastName(event.target.value)} maxLength={150} />
        </Field>
      </div>
      <RolePicker
        name="security-add-role"
        legend="Role"
        hint="Decides what they can see and do. You can change it later."
        roles={roles}
        value={selectedRole}
        onChange={(key) => {
          setRole(key);
          setError(null);
        }}
        required
      />
    </FormDialog>
  );
}
