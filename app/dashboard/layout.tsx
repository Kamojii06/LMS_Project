import { ReactNode } from "react";
import { Navbar } from "@/app/(public)/_components/Navbar";
import { requireUser } from "@/app/data/user/require-user";
import { DemoReadOnlyBanner } from "@/components/general/DemoReadOnlyBanner";
import { isDemoUser } from "@/lib/demo-account";

export default async function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  const user = await requireUser();
  const isDemo = isDemoUser(user);

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      {isDemo && (
        <DemoReadOnlyBanner role={user.role === "admin" ? "admin" : "user"} />
      )}
      <main className="container mx-auto flex-1 px-4 md:px-6 lg:px-8 py-8">
        {children}
      </main>
    </div>
  );
}
