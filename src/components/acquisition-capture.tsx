"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import {
  ACQUISITION_COOKIE,
  acquisitionAllowed,
  acquisitionCookie,
  acquisitionFromUrl,
  readAcquisitionCookie,
} from "@/lib/acquisition";
import { setVia, viaLabel } from "@/lib/via";

const CONSENT_EVENT = "tact:consent-changed";

/**
 * Captures the campaign that first brought this visitor here, but only after
 * analytics consent. It runs after paint, never blocks the page and silently
 * does nothing when there is no campaign label or referrer. Existing cookies
 * win: this is first touch.
 *
 * Consent can be granted after the first render (the banner sits below the
 * page), so this also reacts to the consent event and the storage event. A
 * visitor who declines has any existing campaign cookie removed.
 */
export function AcquisitionCapture() {
  const pathname = usePathname();

  useEffect(() => {
    let active = true;

    const capture = () => {
      if (!active) return;
      try {
        // Kept in page memory for the aggregate channel count, with or without consent.
        setVia(viaLabel(acquisitionFromUrl(window.location.href, document.referrer)));
        if (!acquisitionAllowed(document.cookie)) {
          if (readAcquisitionCookie(document.cookie)) {
            document.cookie = `${ACQUISITION_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
          }
          return;
        }
        if (readAcquisitionCookie(document.cookie)) return;
        const acquisition = acquisitionFromUrl(window.location.href, document.referrer);
        if (!acquisition) return;
        document.cookie = acquisitionCookie(
          acquisition,
          window.location.protocol === "https:",
        );
      } catch {
        // Measurement must never break a page. A blocked cookie is not an error
        // the visitor should see, and the account simply has no attribution.
      }
    };

    capture();
    window.addEventListener(CONSENT_EVENT, capture);
    window.addEventListener("storage", capture);
    return () => {
      active = false;
      window.removeEventListener(CONSENT_EVENT, capture);
      window.removeEventListener("storage", capture);
    };
  }, [pathname]);

  return null;
}
