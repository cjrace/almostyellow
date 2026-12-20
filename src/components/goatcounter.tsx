"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import Script from "next/script";
import {
  countWithoutQuery,
  flushQueuedEvents,
  isTrackedPath,
  outboundEvent,
  resetPageViewEvents,
  trackEvent,
} from "@/components/analytics";

// One page view per navigation, sent by hand so the path is the pathname
// alone. Without NEXT_PUBLIC_GOATCOUNTER_ENDPOINT (previews, local builds)
// nothing is loaded. The admin pages are not counted. The word counter gets a
// plain page view like any other page, and nothing more: no events, and the
// query string is never sent. Events are in analytics.ts.
export default function GoatCounter() {
  const endpoint = process.env.NEXT_PUBLIC_GOATCOUNTER_ENDPOINT;
  const pathname = usePathname();
  const sentRef = useRef<string | null>(null);

  const send = () => {
    if (!isTrackedPath(pathname) || sentRef.current === pathname) return;
    if (countWithoutQuery({ path: pathname })) sentRef.current = pathname;
  };

  // After the script has loaded, count each client-side navigation
  useEffect(send);

  // A new page view lets once-per-view events be sent again
  useEffect(() => {
    resetPageViewEvents();
  }, [pathname]);

  // Every click on a link to another site is counted, by its hostname and path.
  // trackEvent leaves out the admin pages and the word counter.
  useEffect(() => {
    if (!endpoint) return;
    const onClick = (e: MouseEvent) => {
      // A middle click opens the link in a new tab, and fires auxclick rather
      // than click. Other buttons do not follow it
      if (e.type === "auxclick" && e.button !== 1) return;
      const link = (e.target as Element | null)?.closest("a[href]");
      const href = link?.getAttribute("href");
      if (!href) return;
      const name = outboundEvent(href, window.location.hostname);
      if (name) trackEvent(name);
    };
    document.addEventListener("click", onClick);
    document.addEventListener("auxclick", onClick);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("auxclick", onClick);
    };
  }, [endpoint]);

  if (!endpoint) return null;
  return (
    <Script
      src="https://gc.zgo.at/count.js"
      strategy="afterInteractive"
      data-goatcounter={endpoint}
      data-goatcounter-settings='{"no_onload":true}'
      onReady={() => {
        send();
        flushQueuedEvents();
      }}
    />
  );
}
