import React, { useId } from "react";
import { cn } from "@/lib/utils";

/**
 * Aceternity UI Spotlight adapted to the dark warm VartaCast studio palette.
 * Uses pure SVG + CSS keyframes (no canvas loop) with a safe resting opacity fallback.
 */
export function Spotlight({ className, fill = "#ea580c", fillOpacity = 0.24 }) {
  const filterId = `vartacast-spotlight-${useId().replace(/:/g, "")}`;

  return (
    <svg
      className={cn(
        "animate-spotlight pointer-events-none absolute z-[1] h-[160%] w-[130%] lg:w-[85%] opacity-80 -translate-x-1/2 -translate-y-1/2 motion-reduce:animate-none motion-reduce:opacity-80",
        className
      )}
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 3787 2842"
      fill="none"
      aria-hidden="true"
    >
      <g filter={`url(#${filterId})`}>
        <ellipse
          cx="1924.71"
          cy="273.501"
          rx="1924.71"
          ry="273.501"
          transform="matrix(-0.822377 -0.568943 -0.568943 0.822377 3631.88 2291.09)"
          fill={fill}
          fillOpacity={fillOpacity}
        />
      </g>
      <defs>
        <filter
          id={filterId}
          x="0.860352"
          y="0.838989"
          width="3785.16"
          height="2840.26"
          filterUnits="userSpaceOnUse"
          colorInterpolationFilters="sRGB"
        >
          <feFlood floodOpacity="0" result="BackgroundImageFix" />
          <feBlend mode="normal" in="SourceGraphic" in2="BackgroundImageFix" result="shape" />
          <feGaussianBlur stdDeviation="151" result="effect1_foregroundBlur_1065_8" />
        </filter>
      </defs>
    </svg>
  );
}
