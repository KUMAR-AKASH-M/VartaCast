"use client";

import { Toaster as Sonner } from "sonner";

export function Toaster({ ...props }) {
  return (
    <Sonner
      theme="dark"
      position="bottom-right"
      toastOptions={{
        classNames: {
          toast:
            "bg-gray-900 border border-white/15 text-gray-100 shadow-2xl rounded-xl",
          description: "text-gray-400",
          actionButton: "bg-indigo-600 text-white",
          cancelButton: "bg-gray-800 text-gray-300",
        },
      }}
      {...props}
    />
  );
}
