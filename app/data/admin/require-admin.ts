import "server-only";

import { getServerSession } from "@/app/data/user/get-session";
import { redirect } from "next/navigation";
import { cache } from "react";

export const requireAdmin = cache(async () => {
    const session = await getServerSession();

    if (!session) {
        return redirect("/login");
    }

    if (session.user.role !== "admin") {
        return redirect("/not-admin");
    }

    return session;
});