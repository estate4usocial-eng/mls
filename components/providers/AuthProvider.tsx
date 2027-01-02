"use client";

import {
  useMutation,
  useQuery,
  useQueryClient,
  type Query,
  type QueryClient,
} from "@tanstack/react-query";
import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import type { AuthUser } from "@/lib/types/domain";
import type { MfaChallenge } from "@/lib/auth/mfa";
import { isMfaChallenge } from "@/lib/auth/mfa";
import { CLEAR_SESSION_NOTICE, readSessionNotice, sessionNoticeMessage } from "@/lib/auth/sessionExpiry";
import {
  authMeQuery,
  loginRequest,
  logoutRequest,
  registerRequest,
} from "@/lib/queries/auth";
import { HttpError } from "@/lib/queries/fetcher";
import { qk } from "@/lib/queries/keys";
import { canViewSold } from "@/lib/sold/gate";
import { toast } from "@/lib/ui/toast";

export type AuthMode = "login" | "signup";

export type SignInResult = {
  ok: boolean;
  error?: string;
  needsVerification?: boolean;
  /** Staff account: no session yet; finish with two-step verification. */
  mfa?: MfaChallenge;
};

interface AuthContextValue {
  user: AuthUser | null;
  /** True while a sign-in / sign-up request is in flight. */
  pending: boolean;
  /**
   * Auth dialog state, shared by the navbar, save actions and gated forms.
   * `message` explains why it opened (an expired Studio session, a Studio
   * call that needs two-step verification); null for an ordinary sign-in.
   */
  authDialog: { open: boolean; mode: AuthMode; message: string | null };
  /**
   * Opens the sign-in dialog. `afterAuth` runs once, as soon as a user is
   * signed in by any route (password, Google, Facebook) — so a gated action
   * the visitor clicked continues instead of being lost behind the dialog.
   * Someone signed in who has not accepted the Terms gets those instead.
   */
  openAuth: (mode?: AuthMode, afterAuth?: () => void, message?: string | null) => void;
  closeAuth: () => void;
  /** The Terms of Use a signed-in person must accept before seeing sold data. */
  termsDialogOpen: boolean;
  closeTerms: () => void;
  /** Adopts the user the terms route returned and reloads what was locked. */
  finishTerms: (user: AuthUser) => void;
  signIn: (email: string, password: string) => Promise<SignInResult>;
  signUp: (input: {
    name: string;
    email: string;
    password: string;
    phone: string;
    agreeTerms: boolean;
    emailRecommend?: boolean;
    emailWatchedProperty?: boolean;
    emailWatchedCommunity?: boolean;
    emailWatchedArea?: boolean;
    pushWatchedProperty?: boolean;
  }) => Promise<{ ok: boolean; error?: string; detail?: string }>;
  signOut: () => Promise<void>;
  refresh: () => Promise<AuthUser | null>;
  /** Adopts a user returned by a sign-in route handler (e.g. social sign-in). */
  setSignedInUser: (user: AuthUser) => void;
  /**
   * Adopts the user a two-step verification route returned. The session is a
   * new, verified one, so every cached query is refetched with it and the
   * server-rendered page (the Studio) is re-rendered.
   */
  finishMfaSignIn: (user: AuthUser, accountRestored?: boolean) => void;
  /** Phone verification dialog; resolves true once the phone is verified. */
  phoneDialogOpen: boolean;
  /** Number the dialog opens with: the one passed to verifyPhone, else the account's. */
  phonePrefill: string | null;
  /** Pass a number to verify (and switch the account to) that one. */
  verifyPhone: (phone?: string) => Promise<boolean>;
  finishPhoneVerification: (verified: boolean) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * Display-only copy of the last signed-in user (no email / phone), so a
 * returning visitor's header shows their account on the first client paint
 * instead of flashing "Sign in" while /api/auth/me is in flight. /me always
 * wins once it answers; this is never sent anywhere.
 */
const USER_SNAPSHOT_KEY = "ha_user_snapshot";

function parseUserSnapshot(raw: string | null): AuthUser | null {
  try {
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<AuthUser>;
    if (typeof value?.id !== "number") return null;
    return {
      id: value.id,
      name: typeof value.name === "string" ? value.name : "",
      email: "",
      phone: null,
      phoneVerified: Boolean(value.phoneVerified),
      avatar: typeof value.avatar === "string" ? value.avatar : null,
      canUseStudio: Boolean(value.canUseStudio),
      isStaff: Boolean(value.isStaff),
      soldAccess: value.soldAccess === "terms" || value.soldAccess === "reconfirm" ? value.soldAccess : "ok",
      // Not kept in the snapshot; /me fills them in.
      pendingEmail: null,
      hasPassword: true,
      studioRole: null,
      permissions: [],
      isOwner: false,
      isSuspended: false,
    };
  } catch {
    return null;
  }
}

// useSyncExternalStore needs a stable value per stored string.
let snapshotRaw: string | null | undefined;
let snapshotUser: AuthUser | null = null;

function readUserSnapshot(): AuthUser | null {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(USER_SNAPSHOT_KEY);
  } catch {
    raw = null;
  }
  if (raw !== snapshotRaw) {
    snapshotRaw = raw;
    snapshotUser = parseUserSnapshot(raw);
  }
  return snapshotUser;
}

const noSubscribe = () => () => undefined;
const noSnapshot = () => null;

function writeUserSnapshot(user: AuthUser | null) {
  try {
    if (!user) {
      window.localStorage.removeItem(USER_SNAPSHOT_KEY);
      return;
    }
    const { id, name, avatar, phoneVerified, canUseStudio, isStaff, soldAccess } = user;
    window.localStorage.setItem(
      USER_SNAPSHOT_KEY,
      JSON.stringify({ id, name, avatar, phoneVerified, canUseStudio, isStaff, soldAccess }),
    );
  } catch {
    // Private mode / quota: the snapshot is only a paint hint.
  }
}

/** Everything whose answer depends on whether the person may see sold data. */
const SOLD_QUERY_ROOTS = ["map", "home", "rail", "property", "listings", "market", "communities", "valuation", "estimates"];

function refetchSoldData(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: qk.properties.all });
  for (const root of SOLD_QUERY_ROOTS) void queryClient.invalidateQueries({ queryKey: [root] });
}

/** Set once the Terms opened by themselves, so that happens once per visit. */
const TERMS_SHOWN_KEY = "ha_terms_shown";
/** The Terms can be read, and the Studio used, without the dialog in the way. */
const NO_TERMS_PROMPT = /^\/(terms|privacy|cookies|studio)(\/|$)/;

/** One auth-recovery attempt per window, however many queries 401 at once. */
const AUTH_RECHECK_MS = 10_000;

export function AuthProvider({
  initialUser,
  children,
}: {
  /** Optional server-resolved user; omitted on cached pages (resolved via /me). */
  initialUser?: AuthUser | null;
  children: ReactNode;
}) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const pathname = usePathname();

  /*
   * The user lives in the query cache (qk.auth.me), seeded from the server so
   * the first render never fetches. Everything that changes it — sign-in,
   * social sign-in, sign-out, phone verification — writes the cache.
   */
  const meQuery = useQuery(
    initialUser !== undefined ? { ...authMeQuery, initialData: initialUser } : authMeQuery,
  );
  const resolved = meQuery.data !== undefined;

  // Until /me answers, show the last known account. The server snapshot is
  // null, so hydration matches and the stored account appears right after.
  const snapshot = useSyncExternalStore(noSubscribe, readUserSnapshot, noSnapshot);
  useEffect(() => {
    if (resolved) writeUserSnapshot(meQuery.data ?? null);
  }, [resolved, meQuery.data]);

  const user = resolved ? (meQuery.data ?? null) : snapshot;

  const setUser = useCallback(
    (next: AuthUser | null) => queryClient.setQueryData(qk.auth.me, next),
    [queryClient],
  );

  const [authDialog, setAuthDialog] = useState<AuthContextValue["authDialog"]>({
    open: false,
    mode: "signup",
    message: null,
  });
  const [termsDialogOpen, setTermsDialogOpen] = useState(false);
  const afterTermsRef = useRef<(() => void) | null>(null);
  const [phoneDialogOpen, setPhoneDialogOpen] = useState(false);
  const [phonePrefill, setPhonePrefill] = useState<string | null>(null);

  const afterAuthRef = useRef<(() => void) | null>(null);
  const phoneResolverRef = useRef<((verified: boolean) => void) | null>(null);

  /*
   * Per-user cache hygiene. All per-user data is keyed under ["me", userId],
   * so a different account can't be served stale rows anyway — this also
   * drops the previous account's data from memory on sign-out or a switch,
   * which matters on a shared computer.
   */
  const userId = user?.id ?? null;
  // undefined = /me has not answered yet; its first answer is the baseline,
  // not a sign-in (otherwise every page load would refetch every rail).
  const lastUserId = useRef<number | null | undefined>(
    initialUser !== undefined ? (initialUser?.id ?? null) : undefined,
  );
  useEffect(() => {
    if (!resolved) return;
    if (lastUserId.current === undefined) {
      lastUserId.current = userId;
      return;
    }
    if (lastUserId.current === userId) return;
    const previous = lastUserId.current;
    lastUserId.current = userId;
    const keep = (query: Query) => userId !== null && query.queryKey[1] === userId;
    void queryClient.cancelQueries({ queryKey: qk.meRoot, predicate: (q) => !keep(q) });
    queryClient.removeQueries({ queryKey: qk.meRoot, predicate: (q) => !keep(q) });
    // Anonymous sold caches must not stick after sign-in — refetch list/map/rails.
    if (previous === null && userId !== null) {
      refetchSoldData(queryClient);
    }
  }, [userId, resolved, queryClient]);

  // Run the queued continuation once a user appears. An effect (not the
  // individual sign-in paths) so every route — password, social, a refresh
  // after an OAuth redirect — continues the same way.
  useEffect(() => {
    if (!user || !afterAuthRef.current) return;
    const next = afterAuthRef.current;
    afterAuthRef.current = null;
    next();
  }, [user]);

  const needsTerms = Boolean(user) && !canViewSold(user);

  // Ask once per visit, as soon as the account is known to need it.
  useEffect(() => {
    if (!resolved || !needsTerms || NO_TERMS_PROMPT.test(pathname)) return;
    const timer = window.setTimeout(() => {
      try {
        if (window.sessionStorage.getItem(TERMS_SHOWN_KEY)) return;
        window.sessionStorage.setItem(TERMS_SHOWN_KEY, "1");
      } catch {
        // Storage blocked: ask on each page load.
      }
      setTermsDialogOpen(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [resolved, needsTerms, pathname]);

  const closeTerms = useCallback(() => {
    afterTermsRef.current = null;
    setTermsDialogOpen(false);
  }, []);

  const finishTerms = useCallback(
    (next: AuthUser) => {
      const after = afterTermsRef.current;
      afterTermsRef.current = null;
      setTermsDialogOpen(false);
      setUser(next);
      refetchSoldData(queryClient);
      router.refresh();
      after?.();
    },
    [setUser, queryClient, router],
  );

  const openAuth = useCallback(
    (mode: AuthMode = "signup", afterAuth?: () => void, message: string | null = null) => {
      // A message means a real sign-in is needed (an ended session).
      if (needsTerms && !message) {
        afterTermsRef.current = afterAuth ?? null;
        setTermsDialogOpen(true);
        return;
      }
      afterAuthRef.current = afterAuth ?? null;
      setAuthDialog({ open: true, mode, message });
    },
    [needsTerms],
  );

  const closeAuth = useCallback(() => {
    setAuthDialog((prev) => ({ ...prev, open: false }));
  }, []);

  const refresh = useCallback(async () => {
    try {
      return await queryClient.fetchQuery({ ...authMeQuery, staleTime: 0 });
    } catch {
      // Keep the current user; a transient failure should not sign anyone out.
      return queryClient.getQueryData<AuthUser | null>(qk.auth.me) ?? null;
    }
  }, [queryClient]);

  /*
   * A per-user query answering 401 means the session died mid-visit (expired
   * refresh token, signed out in another tab). Re-check /me once: if the
   * session is really gone the user becomes null, the hygiene effect above
   * clears the cache, and the UI shows signed-out state instead of errors.
   */
  const lastRecheck = useRef(0);
  useEffect(() => {
    return queryClient.getQueryCache().subscribe((event) => {
      if (event.type !== "updated" || event.action.type !== "error") return;
      if (event.query.queryKey[0] !== qk.meRoot[0]) return;
      const error = event.action.error;
      if (!(error instanceof HttpError) || !error.isAuth) return;
      const now = Date.now();
      if (now - lastRecheck.current < AUTH_RECHECK_MS) return;
      lastRecheck.current = now;
      void refresh();
    });
  }, [queryClient, refresh]);

  /*
   * A staff session past its absolute lifetime (RBAC Phase 2) is cleared on
   * the server, which leaves a short-lived notice cookie (lib/auth/
   * sessionExpiry.ts). Whenever it shows up — on load, after a navigation,
   * when the tab regains focus, or after any failed request — the person is
   * signed out here too and asked to sign in again, with the reason.
   */
  const checkSessionNotice = useCallback(() => {
    if (typeof document === "undefined") return;
    const notice = readSessionNotice(document.cookie);
    if (!notice) return;
    document.cookie = CLEAR_SESSION_NOTICE;
    afterAuthRef.current = null;
    setUser(null);
    setAuthDialog({ open: true, mode: "login", message: sessionNoticeMessage(notice) });
  }, [setUser]);

  // The cookie is external state that arrives with a response; look for it
  // after each navigation (a timer callback, so the check never runs mid-render).
  useEffect(() => {
    const timer = window.setTimeout(checkSessionNotice, 0);
    return () => window.clearTimeout(timer);
  }, [checkSessionNotice, pathname]);

  useEffect(() => {
    const onFocus = () => checkSessionNotice();
    window.addEventListener("focus", onFocus);
    const unsubscribeQueries = queryClient.getQueryCache().subscribe((event) => {
      if (event.type === "updated" && event.action.type === "error") checkSessionNotice();
    });
    const unsubscribeMutations = queryClient.getMutationCache().subscribe((event) => {
      if (event.type === "updated" && event.action.type === "error") checkSessionNotice();
    });
    return () => {
      window.removeEventListener("focus", onFocus);
      unsubscribeQueries();
      unsubscribeMutations();
    };
  }, [queryClient, checkSessionNotice]);

  const setSignedInUser = useCallback(
    (next: AuthUser) => {
      setUser(next);
      setAuthDialog((prev) => ({ ...prev, open: false }));
    },
    [setUser],
  );

  const finishMfaSignIn = useCallback(
    (next: AuthUser, accountRestored = false) => {
      setUser(next);
      setAuthDialog((prev) => ({ ...prev, open: false, message: null }));
      // Everything fetched with the old (unverified) session is refetched with
      // the new one, and server-rendered screens pick up the new session.
      void queryClient.invalidateQueries({ queryKey: qk.meRoot });
      router.refresh();
      if (accountRestored) {
        toast.success("Welcome back.", "Your account has been restored and will not be deleted.");
      }
    },
    [setUser, queryClient, router],
  );

  const login = useMutation({ mutationFn: loginRequest });
  const register = useMutation({ mutationFn: registerRequest });
  const logout = useMutation({ mutationFn: logoutRequest });

  const { mutateAsync: loginAsync } = login;
  const signIn = useCallback<AuthContextValue["signIn"]>(
    async (email, password) => {
      try {
        const data = await loginAsync({ email, password });
        // Staff: no session yet. The dialog continues with two-step verification.
        if (isMfaChallenge(data)) return { ok: false, mfa: data };
        setUser(data?.user ?? null);
        setAuthDialog((prev) => ({ ...prev, open: false }));
        if (data?.accountRestored) {
          toast.success("Welcome back.", "Your account has been restored and will not be deleted.");
        }
        return { ok: true };
      } catch (error) {
        if (error instanceof HttpError) {
          const payload = (error.payload ?? {}) as { needsVerification?: unknown };
          return {
            ok: false,
            error: error.message,
            needsVerification: Boolean(payload.needsVerification),
          };
        }
        return { ok: false, error: "Network error. Please try again." };
      }
    },
    [loginAsync, setUser],
  );

  const { mutateAsync: registerAsync } = register;
  const signUp = useCallback<AuthContextValue["signUp"]>(
    async (input) => {
      try {
        const data = await registerAsync(input);
        // No tokens here by design — the account needs email verification
        // first, so a queued continuation must wait for the eventual sign-in.
        return { ok: true, detail: data?.detail };
      } catch (error) {
        return {
          ok: false,
          error: error instanceof HttpError ? error.message : "Network error. Please try again.",
        };
      }
    },
    [registerAsync],
  );

  const { mutateAsync: logoutAsync } = logout;
  const signOut = useCallback(async () => {
    try {
      await logoutAsync();
    } catch {
      // Clear locally regardless; the cookies are httpOnly and expire anyway.
    } finally {
      afterAuthRef.current = null;
      setUser(null);
    }
  }, [logoutAsync, setUser]);

  const verifyPhone = useCallback((phone?: string) => {
    // A second request while the dialog is open supersedes the first.
    phoneResolverRef.current?.(false);
    setPhonePrefill(phone ?? null);
    setPhoneDialogOpen(true);
    return new Promise<boolean>((resolve) => {
      phoneResolverRef.current = resolve;
    });
  }, []);

  const finishPhoneVerification = useCallback((verified: boolean) => {
    setPhoneDialogOpen(false);
    const resolve = phoneResolverRef.current;
    phoneResolverRef.current = null;
    resolve?.(verified);
  }, []);

  const pending = login.isPending || register.isPending;

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      pending,
      authDialog,
      openAuth,
      closeAuth,
      termsDialogOpen,
      closeTerms,
      finishTerms,
      signIn,
      signUp,
      signOut,
      refresh,
      setSignedInUser,
      finishMfaSignIn,
      phoneDialogOpen,
      phonePrefill,
      verifyPhone,
      finishPhoneVerification,
    }),
    [
      user,
      pending,
      authDialog,
      openAuth,
      closeAuth,
      termsDialogOpen,
      closeTerms,
      finishTerms,
      signIn,
      signUp,
      signOut,
      refresh,
      setSignedInUser,
      finishMfaSignIn,
      phoneDialogOpen,
      phonePrefill,
      verifyPhone,
      finishPhoneVerification,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within <AuthProvider>");
  return context;
}

/** Per-user query keys for the signed-in user, or null when signed out. */
export function useUserKeys() {
  const { user } = useAuth();
  return useMemo(() => (user ? qk.me(user.id) : null), [user]);
}
