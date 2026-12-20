"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import Script from "next/script";

declare global {
  interface Window {
    goatcounter?: { count: (vars: { path: string }) => void };
  }
}

// Everything is counted except the admin pages. The word counter gets a plain
// page view like any other page, and nothing more: no events, and the path
// below never carries its query string.
export function isTrackedPath(pathname: string) {
  const path = pathname.replace(/\/$/, "");
  return path !== "/admin" && !path.startsWith("/admin/");
}

// One page view per navigation, sent by hand so the path is the pathname
// alone. Without NEXT_PUBLIC_GOATCOUNTER_ENDPOINT (previews, local builds)
// nothing is loaded.
export default function GoatCounter() {
  const endpoint = process.env.NEXT_PUBLIC_GOATCOUNTER_ENDPOINT;
  const pathname = usePathname();
  const sentRef = useRef<string | null>(null);

  const send = () => {
    if (!window.goatcounter || !isTrackedPath(pathname)) return;
    if (sentRef.current === pathname) return;
    sentRef.current = pathname;
    window.goatcounter.count({ path: pathname });
  };

  // After the script has loaded, count each client-side navigation
  useEffect(send);

  if (!endpoint) return null;
  return (
    <Script
      src="https://gc.zgo.at/count.js"
      strategy="afterInteractive"
      data-goatcounter={endpoint}
      data-goatcounter-settings='{"no_onload":true}'
      onReady={send}
    />
  );
}
