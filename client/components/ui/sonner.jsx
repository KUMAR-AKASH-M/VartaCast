"use client";

import { Toaster as Sonner } from "sonner";

export function Toaster({ ...props }) {
  return (
    <Sonner
      theme="light"
      position="bottom-left"
      toastOptions={{
        classNames: {
          toast:
            "bg-[#FAF8F4] border border-black/10 text-[#171614] shadow-2xl rounded-xl",
          description: "text-[#4A463F]",
          actionButton: "bg-[#C2361F] text-white",
          cancelButton: "bg-[#EFECE4] text-[#171614]",
        },
      }}
      {...props}
    />
  );
}
