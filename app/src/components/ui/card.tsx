import * as React from "react";

import { cn } from "@/lib/utils";

function Card({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card"
      className={cn(
        "flex flex-col gap-2 rounded-sm border border-border bg-card p-5 text-card-foreground",
        className,
      )}
      {...props}
    />
  );
}

export { Card };
