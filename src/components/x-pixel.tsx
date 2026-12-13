"use client";

import { useEffect } from "react";
import { loadXPixel } from "@/lib/x-pixel";
import { X_PIXEL_ENABLED } from "@/lib/x-pixel-config";

/** Loads the X pixel (page views) once analytics consent exists, including right after the visitor allows it. */
export function XPixel() {
  useEffect(() => {
    if (!X_PIXEL_ENABLED) return;
    loadXPixel();
    const onChange = () => loadXPixel();
    window.addEventListener("tact:consent-changed", onChange);
    return () => window.removeEventListener("tact:consent-changed", onChange);
  }, []);
  return null;
}
