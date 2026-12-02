"use client";

import { useRef } from "react";
import { useInView, useReducedMotion } from "motion/react";
import { BackgroundBeams } from "@/components/ui/background-beams";

export function HeroBeams() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { amount: 0 });
  const reduce = useReducedMotion();

  return (
    <div ref={ref} className="absolute inset-0" aria-hidden>
      {inView && !reduce ? (
        <BackgroundBeams className="opacity-70" />
      ) : (
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(60% 50% at 20% 0%, rgba(46,124,246,0.14), transparent 70%)",
          }}
        />
      )}
    </div>
  );
}
