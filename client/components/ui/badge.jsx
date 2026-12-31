import * as React from "react";
import { cva } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors",
  {
    variants: {
      variant: {
        default: "border-[rgba(179,52,30,.3)] bg-[#FBE9E4] text-[#8F2A16]",
        success: "border-[rgba(47,93,61,.35)] bg-[#E6F0E8] text-[#2F5D3D]",
        warning: "border-[rgba(122,85,16,.35)] bg-[#F7EDD8] text-[#7A5510]",
        destructive: "border-[rgba(143,42,22,.4)] bg-[#FBE9E4] text-[#8F2A16]",
        secondary: "border-white/10 bg-gray-800 text-gray-300",
        outline: "border-white/20 text-gray-200",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

function Badge({ className, variant, ...props }) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
