"use client";

import { DEMO_READ_ONLY_MESSAGE } from "@/lib/demo-account";
import { ReactNode } from "react";
import { toast } from "sonner";

export function DemoReadOnlyGuard({
  active,
  children,
}: {
  active: boolean;
  children: ReactNode;
}) {
  if (!active) {
    return <>{children}</>;
  }

  return (
    <div
      onSubmitCapture={(e) => {
        e.preventDefault();
        e.stopPropagation();
        toast.info(DEMO_READ_ONLY_MESSAGE);
      }}
    >
      {children}
    </div>
  );
}
