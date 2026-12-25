"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { backupCodesFrom } from "@/lib/auth/mfa";
import { fetchJson, HttpError, type FetchJsonOptions } from "@/lib/queries/fetcher";
import { qk } from "@/lib/queries/keys";
import { readReauthGrant, reauthHeaders, reauthTokens, withReauth } from "@/lib/studio/reauth";
import {
  ACCESS_PROXY,
  auditQuery,
  errorDetail,
  staffQuery,
  toLoginPage,
  type AccessCatalogue,
  type AccessMember,
  type AccessMemberDetail,
  type AccessRole,
  type AddMemberInput,
  type AddMemberResult,
  type AuditFilters,
  type AuditPage,
  type ChainVerification,
  type MemberPatch,
  type MfaStatus,
  type RoleInput,
  type SecurityOverview,
  type StaffFilters,
  type SuspensionResult,
} from "@/lib/studio/access";

/**
 * Security section data (RBAC), fetched in the browser through the
 * `/api/studio/access/*` proxy. Keys live under `["me", viewerId, "studio",
 * "access"]`; the viewer id comes from the server-rendered page, so queries
 * start on the first paint instead of waiting for the auth provider.
 *
 * Writes go through `sensitive()`: the backend asks for a fresh re-auth token
 * on role, override, suspension and MFA-reset calls (RBAC Phase 2), and the
 * wrapper answers a 403 `reauth_required` with the Re-confirm dialog and one
 * retry (lib/studio/reauth.ts). Calls the backend doesn't guard are unaffected.
 */

/** fetchJson, but a 4xx shows the backend's own words (`detail`, or a field error). */
async function accessJson<T>(path: string, options: FetchJsonOptions = {}): Promise<T> {
  try {
    return await fetchJson<T>(`${ACCESS_PROXY}/${path}`, { cache: "no-store", ...options });
  } catch (error) {
    if (error instanceof HttpError && error.status >= 400 && error.status < 500) {
      const fallback =
        error.status === 404 && !error.payload
          ? "Security tools aren't available on the server yet."
          : error.message;
      throw new HttpError(errorDetail(error.payload, fallback), error.status, error.fieldErrors, error.payload);
    }
    throw error;
  }
}

/** `accessJson` for a write the backend may guard with step-up re-authentication. */
function sensitive<T>(path: string, options: FetchJsonOptions): Promise<T> {
  return withReauth((token) =>
    accessJson<T>(path, { ...options, headers: { ...options.headers, ...reauthHeaders(token) } }),
  );
}

export function useSecurityOverview(viewerId: number) {
  return useQuery({
    queryKey: qk.me(viewerId).accessOverview,
    queryFn: ({ signal }) =>
      accessJson<SecurityOverview>("overview", { signal, fallback: "Could not load the security overview." }),
  });
}

/** Hash-chain check. Only for audit.view holders; pass `enabled: false` otherwise. */
export function useChainVerification(viewerId: number, enabled: boolean) {
  return useQuery({
    queryKey: qk.me(viewerId).accessVerify,
    enabled,
    queryFn: ({ signal }) =>
      accessJson<ChainVerification>("audit/verify", { signal, fallback: "Could not verify the audit log." }),
    staleTime: 60_000,
  });
}

export function useAccessCatalogue(viewerId: number, enabled = true) {
  return useQuery({
    queryKey: qk.me(viewerId).accessCatalogue,
    enabled,
    queryFn: ({ signal }) =>
      accessJson<AccessCatalogue>("catalogue", { signal, fallback: "Could not load the permission list." }),
    // The catalogue only changes with a backend release.
    staleTime: 10 * 60_000,
  });
}

export function useAccessRoles(viewerId: number, enabled = true) {
  return useQuery({
    queryKey: qk.me(viewerId).accessRoles,
    enabled,
    queryFn: async ({ signal }) =>
      (await accessJson<{ results: AccessRole[] }>("roles", { signal, fallback: "Could not load roles." })).results,
  });
}

export function useStaffList(viewerId: number, filters: StaffFilters) {
  const { q, role, status } = filters;
  return useQuery({
    queryKey: qk.me(viewerId).accessStaff(q, role, status),
    queryFn: async ({ signal }) =>
      (
        await accessJson<{ results: AccessMember[] }>(`staff${staffQuery({ q, role, status })}`, {
          signal,
          fallback: "Could not load the team.",
        })
      ).results,
    placeholderData: keepPreviousData,
  });
}

export function useStaffMember(viewerId: number, memberId: number | null) {
  return useQuery({
    queryKey: qk.me(viewerId).accessMember(memberId ?? -1),
    enabled: memberId !== null,
    queryFn: ({ signal }) =>
      accessJson<AccessMemberDetail>(`staff/${memberId}`, { signal, fallback: "Could not load this member." }),
  });
}

export function useAuditLog(viewerId: number, filters: AuditFilters) {
  const query = auditQuery(filters);
  return useQuery({
    queryKey: qk.me(viewerId).accessAudit(query),
    queryFn: ({ signal }) => accessJson<AuditPage>(`audit${query}`, { signal, fallback: "Could not load the audit log." }),
    placeholderData: keepPreviousData,
  });
}

/* ------------------------------------------------------------------ Mutations */

/** Every write can change counts, members, roles and the audit trail: refresh them all. */
function useInvalidateAccess(viewerId: number) {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: qk.me(viewerId).accessAll });
}

export function useCreateRole(viewerId: number) {
  const invalidate = useInvalidateAccess(viewerId);
  return useMutation({
    mutationFn: async (input: RoleInput) => {
      const data = await sensitive<AccessRole | { role: AccessRole } | null>("roles", {
        method: "POST",
        body: input,
        fallback: "Could not create the role.",
      });
      // The created role, whether it comes bare or wrapped as {role}.
      if (!data || typeof data !== "object") return null;
      return "role" in data ? data.role : data;
    },
    onSettled: invalidate,
  });
}

export function useUpdateRole(viewerId: number) {
  const invalidate = useInvalidateAccess(viewerId);
  return useMutation({
    mutationFn: ({ key, patch }: { key: string; patch: Partial<RoleInput> }) =>
      sensitive<AccessRole>(`roles/${encodeURIComponent(key)}`, {
        method: "PATCH",
        body: patch,
        fallback: "Could not save the role.",
      }),
    onSettled: invalidate,
  });
}

export function useDeleteRole(viewerId: number) {
  const invalidate = useInvalidateAccess(viewerId);
  return useMutation({
    mutationFn: (key: string) =>
      sensitive<unknown>(`roles/${encodeURIComponent(key)}`, { method: "DELETE", fallback: "Could not delete the role." }),
    onSettled: invalidate,
  });
}

export function useAddMember(viewerId: number) {
  const invalidate = useInvalidateAccess(viewerId);
  return useMutation({
    mutationFn: (input: AddMemberInput) =>
      sensitive<AddMemberResult>("staff", { method: "POST", body: input, fallback: "Could not add that person." }),
    onSettled: invalidate,
  });
}

export function useUpdateMember(viewerId: number) {
  const invalidate = useInvalidateAccess(viewerId);
  return useMutation({
    mutationFn: ({ memberId, patch }: { memberId: number; patch: MemberPatch }) =>
      sensitive<AccessMember>(`staff/${memberId}`, { method: "PATCH", body: patch, fallback: "Could not update access." }),
    onSettled: invalidate,
  });
}

export function useRemoveMember(viewerId: number) {
  const invalidate = useInvalidateAccess(viewerId);
  return useMutation({
    mutationFn: (memberId: number) =>
      sensitive<unknown>(`staff/${memberId}`, { method: "DELETE", fallback: "Could not remove Studio access." }),
    onSettled: invalidate,
  });
}

export function useSuspendAccount(viewerId: number) {
  const invalidate = useInvalidateAccess(viewerId);
  return useMutation({
    mutationFn: ({ userId, reason }: { userId: number; reason: string }) =>
      sensitive<SuspensionResult>(`accounts/${userId}/suspend`, {
        method: "POST",
        body: { reason },
        fallback: "Could not suspend the account.",
      }),
    onSettled: invalidate,
  });
}

export function useReinstateAccount(viewerId: number) {
  const invalidate = useInvalidateAccess(viewerId);
  return useMutation({
    mutationFn: (userId: number) =>
      sensitive<SuspensionResult>(`accounts/${userId}/reinstate`, {
        method: "POST",
        body: {},
        fallback: "Could not reinstate the account.",
      }),
    onSettled: invalidate,
  });
}

export function useRevokeSessions(viewerId: number) {
  const invalidate = useInvalidateAccess(viewerId);
  return useMutation({
    mutationFn: (userId: number) =>
      sensitive<unknown>(`accounts/${userId}/revoke-sessions`, {
        method: "POST",
        body: {},
        fallback: "Could not sign the account out.",
      }),
    onSettled: invalidate,
  });
}

/* ------------------------------------------------- Two-step verification (Phase 2) */

/** The viewer's own two-step verification: enrolled, since when, backup codes left. */
export function useMfaStatus(viewerId: number) {
  return useQuery({
    queryKey: qk.me(viewerId).accessMfaStatus,
    queryFn: ({ signal }) =>
      accessJson<MfaStatus>("mfa/status", { signal, fallback: "Could not load your two-step verification status." }),
  });
}

/** The viewer's own sign-ins, newest first, 50 per page. */
export function useMyLogins(viewerId: number, page = 1, enabled = true) {
  return useQuery({
    queryKey: qk.me(viewerId).accessMyLogins(page),
    enabled,
    queryFn: async ({ signal }) =>
      toLoginPage(
        await accessJson<unknown>(`me/logins${page > 1 ? `?page=${page}` : ""}`, {
          signal,
          fallback: "Could not load your sign-ins.",
        }),
        page,
      ),
    placeholderData: keepPreviousData,
  });
}

/** A team member's sign-ins (team.view or audit.view). Pass `memberId: null` to stay idle. */
export function useStaffLogins(viewerId: number, memberId: number | null, page = 1) {
  return useQuery({
    queryKey: qk.me(viewerId).accessStaffLogins(memberId ?? -1, page),
    enabled: memberId !== null,
    queryFn: async ({ signal }) =>
      toLoginPage(
        await accessJson<unknown>(`staff/${memberId}/logins${page > 1 ? `?page=${page}` : ""}`, {
          signal,
          fallback: "Could not load this member's sign-ins.",
        }),
        page,
      ),
    placeholderData: keepPreviousData,
  });
}

/** New backup codes for the viewer (re-auth required). Resolves the codes, shown once. */
export function useRegenerateBackupCodes(viewerId: number) {
  const invalidate = useInvalidateAccess(viewerId);
  return useMutation({
    mutationFn: async () => {
      const data = await sensitive<unknown>("mfa/backup-codes", {
        method: "POST",
        body: {},
        fallback: "Could not create new backup codes.",
      });
      const codes = backupCodesFrom(data);
      if (codes.length === 0) throw new HttpError("The server didn't send any backup codes. Please try again.", 502);
      return codes;
    },
    onSettled: invalidate,
  });
}

/** Owner: delete a member's authenticator and backup codes (re-auth required). */
export function useResetMfa(viewerId: number) {
  const invalidate = useInvalidateAccess(viewerId);
  return useMutation({
    mutationFn: (userId: number) =>
      sensitive<unknown>(`accounts/${userId}/reset-mfa`, {
        method: "POST",
        body: {},
        fallback: "Could not reset two-step verification.",
      }),
    onSettled: invalidate,
  });
}

/**
 * `POST reauth/ {code}` → a re-auth token, kept in memory (lib/studio/reauth)
 * for its lifetime. Used by the Re-confirm dialog; resolves the token.
 */
export async function confirmReauth(code: string): Promise<string> {
  const data = await accessJson<unknown>("reauth", {
    method: "POST",
    body: { code },
    fallback: "That code didn't work. Please try again.",
  });
  const grant = readReauthGrant(data);
  if (!grant) throw new HttpError("The server didn't confirm it's you. Please try again.", 502);
  reauthTokens.set(grant.token, grant.expiresIn);
  return grant.token;
}
