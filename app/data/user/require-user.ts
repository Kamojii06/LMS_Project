import "server-only";

import { getServerSession } from "@/app/data/user/get-session";
import { redirect } from "next/navigation";
import { cache } from "react";

export const requireUser = cache(async () => {
  const session = await getServerSession();

  if (!session || session.user.banned) {
    return redirect("/login");
  }

  return session.user;
});
