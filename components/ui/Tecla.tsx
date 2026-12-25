import type { ComponentProps } from "react";
import { cn } from "./cn";

/** Una tecla o un atajo («Ctrl K»). */
export function Tecla({ className, ...props }: ComponentProps<"kbd">) {
  return (
    <kbd
      data-slot="tecla"
      className={cn(
        "inline-flex h-5 min-w-5 items-center justify-center rounded border border-line bg-muted px-1.5 font-mono text-[11px] leading-none font-medium whitespace-nowrap text-muted-foreground",
        className
      )}
      {...props}
    />
  );
}
