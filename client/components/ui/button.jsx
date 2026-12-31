import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-[#C2361F] text-white hover:bg-[#A82E1A] border border-[#C2361F]",
        primary: "bg-[#C2361F] text-white hover:bg-[#A82E1A] shadow-[0_8px_24px_rgba(194,54,31,0.28)]",
        destructive: "bg-[#8F2A16] text-white hover:bg-[#7A2212] border border-[#8F2A16]",
        outline: "border border-white/15 bg-gray-800/80 text-gray-100 hover:bg-gray-700 hover:text-white",
        secondary: "bg-gray-800 text-gray-100 border border-white/15 hover:bg-gray-700",
        ghost: "text-gray-300 hover:bg-white/10 hover:text-white",
        link: "text-[#B3341E] underline-offset-4 hover:underline",
      },
      size: {
        default: "min-h-[44px] px-4 py-2",
        xs: "min-h-[36px] px-3 text-xs",
        sm: "min-h-[40px] px-3.5 text-[13px]",
        lg: "min-h-[48px] px-6 text-base",
        icon: "h-11 w-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

const Button = React.forwardRef(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";

export { Button, buttonVariants };
