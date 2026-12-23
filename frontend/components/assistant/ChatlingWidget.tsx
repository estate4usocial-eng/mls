"use client";

import Script from "next/script";
import { useEffect } from "react";

/** Chatling chatbot; override per environment with NEXT_PUBLIC_CHATLING_BOT_ID. */
const CHATBOT_ID = process.env.NEXT_PUBLIC_CHATLING_BOT_ID?.trim() || "4226192824";

declare global {
  interface Window {
    chtlConfig?: { chatbotId: string };
  }
}

if (typeof window !== "undefined") {
  window.chtlConfig = { chatbotId: CHATBOT_ID };
}

/**
 * The site's chat assistant (Chatling), mounted by the site and map layouts.
 *
 * The embed reads `window.chtlConfig` when it runs, so the config is set
 * when this module loads in the browser, before the script is rendered. It finds itself by the
 * `chtl-script` id, so that id stays. The bubble it adds lives outside React;
 * leaving these layouts (e.g. for Studio) flags <html> so globals.css hides
 * it, and coming back shows it again without loading the script twice.
 */
export function ChatlingWidget() {
  useEffect(() => {
    const root = document.documentElement;
    delete root.dataset.chatHidden;
    return () => {
      root.dataset.chatHidden = "true";
    };
  }, []);

  return (
    <Script
      id="chtl-script"
      src="https://chatling.ai/js/embed.js"
      data-id={CHATBOT_ID}
      strategy="lazyOnload"
    />
  );
}
