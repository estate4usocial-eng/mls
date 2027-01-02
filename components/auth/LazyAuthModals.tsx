"use client";

import dynamic from "next/dynamic";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useAuth } from "@/components/providers/AuthProvider";
import { AUTH_ERROR_PARAM, MFA_REDIRECT_PARAM } from "@/lib/auth/redirect-errors";

const loadAuthModal = () => import("@/components/auth/AuthModal");
const loadTermsModal = () => import("@/components/auth/TermsModal");
const loadPhoneVerifyModal = () => import("@/components/auth/PhoneVerifyModal");

const AuthModal = dynamic(() => loadAuthModal().then((mod) => ({ default: mod.AuthModal })), {
  ssr: false,
  loading: () => null,
});
const TermsModal = dynamic(() => loadTermsModal().then((mod) => ({ default: mod.TermsModal })), {
  ssr: false,
  loading: () => null,
});
const PhoneVerifyModal = dynamic(
  () => loadPhoneVerifyModal().then((mod) => ({ default: mod.PhoneVerifyModal })),
  { ssr: false, loading: () => null },
);

const noSubscribe = () => () => {};
/** An OAuth redirect error to show, or a staff sign-in to finish with two-step verification. */
const hasRedirectError = () => {
  const params = new URLSearchParams(window.location.search);
  return params.has(AUTH_ERROR_PARAM) || params.has(MFA_REDIRECT_PARAM);
};
// Server and hydration render: no dialog, so the markup matches.
const noRedirectError = () => false;

/**
 * The sign-in and phone-verification dialogs, kept out of every page's
 * initial JavaScript. Most visits never open them, yet they (forms, password
 * strength, OTP input, social buttons) were parsed and run on every page load.
 *
 * Each dialog mounts the first time it is asked for (or when the URL carries
 * an OAuth redirect error for the sign-in dialog to show) and then stays
 * mounted. The code is fetched in idle time after load, so opening one is
 * still instant.
 */
export function LazyAuthModals() {
  const { authDialog, termsDialogOpen, phoneDialogOpen } = useAuth();
  const redirectError = useSyncExternalStore(noSubscribe, hasRedirectError, noRedirectError);
  const [authOpened, setAuthOpened] = useState(false);
  const [termsMounted, setTermsMounted] = useState(false);
  const [phoneMounted, setPhoneMounted] = useState(false);
  if (termsDialogOpen && !termsMounted) setTermsMounted(true);
  if (authDialog.open && !authOpened) setAuthOpened(true);
  // Once the dialog has stripped the param from the URL it stays mounted via authOpened.
  const authMounted = authOpened || redirectError;
  if (phoneDialogOpen && !phoneMounted) setPhoneMounted(true);

  useEffect(() => {
    const warm = () => {
      void loadAuthModal();
      void loadPhoneVerifyModal();
    };
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(warm, { timeout: 4000 });
      return () => window.cancelIdleCallback(id);
    }
    const timer = window.setTimeout(warm, 2500);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <>
      {authMounted ? <AuthModal /> : null}
      {termsMounted ? <TermsModal /> : null}
      {phoneMounted ? <PhoneVerifyModal /> : null}
    </>
  );
}
