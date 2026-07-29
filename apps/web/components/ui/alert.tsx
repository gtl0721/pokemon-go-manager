import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

const VARIANT_STYLES = {
  error: "border-red-200 bg-red-50 text-red-800",
  info: "border-blue-200 bg-blue-50 text-blue-800",
  success: "border-emerald-200 bg-emerald-50 text-emerald-800",
  warning: "border-amber-200 bg-amber-50 text-amber-900",
} as const;

type AlertProps = HTMLAttributes<HTMLDivElement> & {
  variant?: keyof typeof VARIANT_STYLES;
};

export function Alert({
  children,
  className,
  variant = "info",
  ...props
}: AlertProps) {
  return (
    <div
      className={cn(
        "rounded-xl border px-4 py-3 text-sm leading-6",
        VARIANT_STYLES[variant],
        className,
      )}
      role={variant === "error" ? "alert" : "status"}
      {...props}
    >
      {children}
    </div>
  );
}
