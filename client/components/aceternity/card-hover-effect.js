"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { cn } from "@/lib/utils";

/**
 * Aceternity UI Card Hover Effect adapted for VartaCast dark studio feature cards.
 */
export function HoverEffect({ items, className, layoutId = "landingHoverBackground" }) {
  const [hoveredIndex, setHoveredIndex] = useState(null);

  return (
    <div className={cn("grid grid-cols-1 md:grid-cols-3 gap-4", className)}>
      {items.map((item, idx) => (
        <motion.div
          key={item.step || item.title}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, delay: 0.06 + idx * 0.05, ease: "easeOut" }}
          whileHover={{ y: -2 }}
          className="relative group block p-1.5 h-full w-full"
          onMouseEnter={() => setHoveredIndex(idx)}
          onMouseLeave={() => setHoveredIndex(null)}
        >
          <AnimatePresence>
            {hoveredIndex === idx && (
              <motion.span
                className="absolute inset-0 h-full w-full bg-gradient-to-br from-orange-500/20 via-orange-500/10 to-indigo-500/20 border border-orange-500/30 block rounded-2xl pointer-events-none"
                layoutId={layoutId}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1, transition: { duration: 0.15 } }}
                exit={{ opacity: 0, transition: { duration: 0.15, delay: 0.05 } }}
              />
            )}
          </AnimatePresence>

          <div className="rounded-2xl h-full w-full p-5 overflow-hidden bg-gray-900/90 backdrop-blur-md border border-white/15 group-hover:border-orange-400/40 transition-colors relative z-10 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2">
                {(item.number || item.step) && (
                  <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-gray-200">
                    {item.number && (
                      <span className="text-orange-400 font-mono mr-1.5">{item.number}</span>
                    )}
                    {item.step}
                  </span>
                )}
                {item.icon && (
                  <span className="text-gray-200 group-hover:text-orange-300 transition-colors">
                    {item.icon}
                  </span>
                )}
              </div>
              <h3 className="text-lg font-semibold text-white mt-2.5">
                {item.title}
              </h3>
              <p className="text-base text-gray-100 mt-2 leading-relaxed">
                {item.description}
              </p>
            </div>
          </div>
        </motion.div>
      ))}
    </div>
  );
}
