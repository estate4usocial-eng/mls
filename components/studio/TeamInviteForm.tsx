"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { StudioAlert, StudioBack, StudioPage } from "@/components/studio/chrome";
import { StudioSelect } from "@/components/studio/StudioSelect";
import { StudioButton } from "@/components/studio/StudioButton";
import { Card, CardHeader } from "@/components/studio/ui";
import { Field, Input } from "@/components/ui/Field";
import { useGrantStudioAccess } from "@/lib/queries/studio";
import type { TeamRole } from "@/lib/api/studio";

export function TeamInviteForm() {
  const router = useRouter();
  const grantAccess = useGrantStudioAccess();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<TeamRole>("author");
  const [error, setError] = useState<string | null>(null);

  async function grant(event: FormEvent) {
    event.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) return;
    setError(null);
    try {
      await grantAccess.mutateAsync({ email: trimmed, role });
      router.push("/studio/team?added=1");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not grant access.");
    }
  }

  return (
    <div className="space-y-4">
      <StudioBack href="/studio/team">Back to team</StudioBack>
      <StudioPage
        kicker="Workspace"
        title="Add team member"
        description="They need an account on the site first. Ask them to sign up, then enter the same email here and choose their access level."
      >
        {error ? <StudioAlert>{error}</StudioAlert> : null}
        <Card className="max-w-xl">
          <form onSubmit={grant} className="space-y-4">
            <CardHeader title="Invite" headingLevel={3} description="Access starts as soon as you add them." />
            <Field label="Email" htmlFor="team-email" required>
              <Input
                id="team-email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="name@example.com"
                required
              />
            </Field>
            <Field label="Access level" htmlFor="team-role">
              <StudioSelect id="team-role" value={role} onChange={(event) => setRole(event.target.value as TeamRole)}>
                <option value="author">Writer — blog only</option>
                <option value="admin">Administrator — full Studio</option>
              </StudioSelect>
            </Field>
            <div className="flex flex-wrap gap-2 border-t border-studio-line pt-4">
              <StudioButton type="submit" variant="primary" disabled={grantAccess.isPending || !email.trim()}>
                {grantAccess.isPending ? "Working…" : "Add to team"}
              </StudioButton>
              <StudioButton type="button" variant="ghost" disabled={grantAccess.isPending} onClick={() => router.push("/studio/team")}>
                Cancel
              </StudioButton>
            </div>
          </form>
        </Card>
      </StudioPage>
    </div>
  );
}
