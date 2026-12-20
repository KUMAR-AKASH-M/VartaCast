"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

/**
 * Aceternity UI Card Hover Effect adapted for VartaCast dark studio cards.
 * Uses a warm orange/red palette, whileInView reveal, and hover-only media guard for touch safety.
 */
export function HoverEffect({ items, className, layoutId = "landingHoverBackground" }) {
  const [hoveredIndex, setHoveredIndex] = useState(null);
  const [canHover, setCanHover] = useState(false);
  const shouldReduceMotion = useReducedMotion();

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(hover: hover) and (pointer: fine)");
    const update = () => {
      setCanHover(mq.matches);
      if (!mq.matches) setHoveredIndex(null);
    };
    update();
    if (mq.addEventListener) {
      mq.addEventListener("change", update);
      return () => mq.removeEventListener("change", update);
    }
    mq.addListener(update);
    return () => mq.removeListener(update);
  }, []);

  const handlePointerEnter = (idx, e) => {
    if (!canHover) return;
    if (e?.pointerType && e.pointerType !== "mouse") return;
    setHoveredIndex(idx);
  };

  const handlePointerLeave = () => {
    if (!canHover) return;
    setHoveredIndex(null);
  };

  return (
    <div
      className={cn("grid grid-cols-1 md:grid-cols-3 gap-4", className)}
      onPointerLeave={handlePointerLeave}
    >
      {items.map((item, idx) => (
        <motion.div
          key={item.number || item.step || item.title}
          initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={
            shouldReduceMotion
              ? { duration: 0 }
              : { duration: 0.35, delay: Math.min(idx * 0.05, 0.25), ease: "easeOut" }
          }
          whileHover={canHover && !shouldReduceMotion ? { y: -2 } : undefined}
          className="relative group block p-1.5 h-full w-full"
          onPointerEnter={(e) => handlePointerEnter(idx, e)}
          onPointerLeave={handlePointerLeave}
        >
          <AnimatePresence>
            {canHover && hoveredIndex === idx && (
              <motion.span
                aria-hidden="true"
                className="absolute inset-0 h-full w-full bg-gradient-to-br from-orange-500/20 via-orange-600/10 to-red-600/20 border border-orange-500/35 block rounded-2xl pointer-events-none"
                layoutId={shouldReduceMotion ? undefined : layoutId}
                initial={{ opacity: 0 }}
                animate={{
                  opacity: 1,
                  transition: shouldReduceMotion ? { duration: 0 } : { duration: 0.15 },
                }}
                exit={{
                  opacity: 0,
                  transition: shouldReduceMotion ? { duration: 0 } : { duration: 0.15, delay: 0.05 },
                }}
              />
            )}
          </AnimatePresence>

          <div className="rounded-2xl h-full w-full p-5 overflow-hidden bg-gray-900/90 backdrop-blur-md border border-white/15 [@media(hover:hover)]:group-hover:border-orange-400/40 transition-colors relative z-10 flex flex-col justify-start">
            <div className="flex items-center justify-between gap-2">
              {(item.number || item.step) && (
                <span className="text-sm font-mono font-bold uppercase tracking-wider text-orange-300">
                  {item.number}
                  {item.step && (
                    <span className={item.number ? "ml-1.5 text-gray-200 font-sans" : "text-gray-200 font-sans"}>
                      {item.step}
                    </span>
                  )}
                </span>
              )}
              {item.icon && (
                <span className="text-gray-200 [@media(hover:hover)]:group-hover:text-orange-300 transition-colors">
                  {item.icon}
                </span>
              )}
            </div>
            <h3 className="text-lg font-semibold text-white mt-2.5">
              {item.title}
            </h3>
            <p className="text-sm sm:text-base text-gray-200 mt-1.5 leading-relaxed">
              {item.description}
            </p>
          </div>
        </motion.div>
      ))}
    </div>
  );
}
