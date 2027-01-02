"use client";

import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/components/providers/AuthProvider";
import { idleAction } from "@/lib/auth/idle";
import { authMeQuery } from "@/lib/queries/auth";
import { toast } from "@/lib/ui/toast";

const KEY = "ha_last_active";
const EVENTS = ["pointerdown", "keydown", "scroll", "touchstart"] as const;

function read(): number | null {
  try {
    return Number(window.localStorage.getItem(KEY)) || null;
  } catch {
    return null;
  }
}

function write(value: number | null) {
  try {
    if (value === null) window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, String(value));
  } catch {
    // Storage blocked: the server still ends the session.
  }
}

/** Signs a person out after an hour without activity, and keeps an active one signed in. */
export function IdleSignOut() {
  const { signOut, openAuth, refresh } = useAuth();
  // /me's own answer: the remembered account shown before it is only a guess.
  const { data: user } = useQuery(authMeQuery);
  const signedIn = user === undefined ? null : user !== null;
  const warned = useRef(false);

  useEffect(() => {
    if (signedIn === null) return;
    if (!signedIn) {
      // A value from an old session must not end the next one.
      write(null);
      return;
    }
    let memory = read() ?? Date.now();
    if (read() === null) write(memory);
    let lastKeepAlive = Date.now();

    const onActivity = () => {
      const now = Date.now();
      // Past the limit, the check below decides, not this click.
      if (idleAction({ now, lastActive: read() ?? memory, lastKeepAlive: now, warned: true }) === "sign-out") return;
      warned.current = false;
      if (now - memory < 15_000) return;
      memory = now;
      write(now);
    };
    const check = () => {
      const action = idleAction({
        now: Date.now(),
        lastActive: read() ?? memory,
        lastKeepAlive,
        warned: warned.current,
      });
      if (action === "sign-out") {
        write(null);
        void signOut().then(() =>
          openAuth("login", undefined, "You were signed out after 60 minutes without activity. Please sign in again."),
        );
      } else if (action === "warn") {
        warned.current = true;
        toast.info("Are you still there?", "You will be signed out in 5 minutes.");
      } else if (action === "keep-alive") {
        lastKeepAlive = Date.now();
        void refresh();
      }
    };

    check();
    const timer = window.setInterval(check, 30_000);
    for (const name of EVENTS) window.addEventListener(name, onActivity, { passive: true, capture: true });
    document.addEventListener("visibilitychange", check);
    return () => {
      window.clearInterval(timer);
      for (const name of EVENTS) window.removeEventListener(name, onActivity, { capture: true });
      document.removeEventListener("visibilitychange", check);
    };
  }, [signedIn, signOut, openAuth, refresh]);

  return null;
}
