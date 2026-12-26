"use client";

import { DemoReadOnlyBanner } from "@/components/general/DemoReadOnlyBanner";
import { authClient } from "@/lib/auth-client";
import { isDemoUser } from "@/lib/demo-account";

export function PublicDemoReadOnlyBanner() {
  const { data: session } = authClient.useSession();
  if (!isDemoUser(session?.user)) {
    return null;
  }
  return (
    <DemoReadOnlyBanner
      role={session?.user?.role === "admin" ? "admin" : "user"}
    />
  );
}
