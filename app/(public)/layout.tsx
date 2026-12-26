import { ReactNode } from "react";
import { PublicDemoReadOnlyBanner } from "@/components/general/PublicDemoReadOnlyBanner";
import { Navbar } from "./_components/Navbar";

export default function LayoutPublic({ children }: { children: ReactNode }) {
  return (
    <div>
      <Navbar />
      <PublicDemoReadOnlyBanner />
      <main className="container mx-auto px-4 md:px-6 lg:px-8 mb-32">
        {children}
      </main>
    </div>
  );
}
