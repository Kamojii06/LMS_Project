import { ReactNode } from "react";
import { Navbar } from "@/app/(public)/_components/Navbar";
import { requireUser } from "@/app/data/user/require-user";

export default async function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  await requireUser();

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="container mx-auto flex-1 px-4 md:px-6 lg:px-8 py-8">
        {children}
      </main>
    </div>
  );
}
