"use client";

import { Fragment, useEffect } from "react";
import { motion, stagger, useAnimate } from "framer-motion";
import { cn } from "@/lib/utils";

/**
 * Aceternity UI TextGenerateEffect tuned for fast, subtle hero reveal.
 */
export function TextGenerateEffect({
  words,
  className,
  duration = 0.25,
  staggerDelay = 0.035,
}) {
  const [scope, animate] = useAnimate();
  const wordsArray = String(words || "").trim().split(/\s+/).filter(Boolean);

  useEffect(() => {
    animate(
      "span",
      { opacity: 1, y: 0 },
      { duration, delay: stagger(staggerDelay), ease: "easeOut" }
    );
  }, [animate, duration, staggerDelay]);

  return (
    <p ref={scope} className={cn("font-light", className)}>
      {wordsArray.map((word, idx) => (
        <Fragment key={`${word}-${idx}`}>
          <motion.span
            initial={{ opacity: 0, y: 4 }}
            className="inline-block"
          >
            {word}
          </motion.span>
          {idx < wordsArray.length - 1 ? " " : ""}
        </Fragment>
      ))}
    </p>
  );
}
