"use client";

import { useReducedMotion } from "motion/react";
import { useMemo, useSyncExternalStore } from "react";
import {
  dur,
  ease,
  parallax,
  parallaxMobile,
  reducedDur,
  reducedTravel,
  spring,
  stagger,
  travel,
  travelMobile,
  type MotionTokens,
} from "../motion";

/** Same breakpoint as the mobile token block in tokens.css. */
const MOBILE_QUERY = "(max-width: 767px)";

function subscribeMobile(cb: () => void) {
  const mq = window.matchMedia(MOBILE_QUERY);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

/**
 * The CSS tokens already shrink travel and parallax on phones; before this, the
 * JS mirror did not, so every Framer-driven element moved at desktop distances
 * on a 390px screen — twice what the design system specifies (§4.9). The
 * server renders desktop values, and phones correct on hydration.
 */
function useIsMobile(): boolean {
  return useSyncExternalStore(
    subscribeMobile,
    () => window.matchMedia(MOBILE_QUERY).matches,
    () => false,
  );
}

/**
 * The ONE place reduced motion is resolved.
 *
 * Components call this and use whatever comes back. No component writes its own
 * `if (reduceMotion)` branch — that is how the previous build ended up with four
 * different reduced-motion strategies across four files.
 *
 * Per DESIGN_SYSTEM.md §4.8, "reduced" does not mean "off". Travel collapses to
 * zero and durations compress, but easing, stagger, and therefore the entire
 * choreographic sequence are preserved.
 */
export function useMotionTokens(): MotionTokens {
  const reduced = useReducedMotion() ?? false;
  const mobile = useIsMobile();

  return useMemo(
    () => ({
      ease,
      spring,
      stagger,
      parallax: mobile ? parallaxMobile : parallax,
      reduced,
      dur: reduced ? reducedDur : dur,
      travel: reduced ? reducedTravel : mobile ? travelMobile : travel,
    }),
    [reduced, mobile],
  );
}
