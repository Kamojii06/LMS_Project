"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import Logo from "@/public/logo.jpg";
import { ThemeToggle } from "@/components/ui/themeToggle";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { authClient } from "@/lib/auth-client";
import { Button, buttonVariants } from "@/components/ui/button";
import { UserDropdown } from "./UserDropdown";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { MenuIcon } from "lucide-react";

const baseNavigationItems = [
  { name: "Home", href: "/" },
  { name: "Courses", href: "/courses" },
  { name: "Dashboard", href: "/dashboard" },
];

export function Navbar() {
  const { data: session, isPending } = authClient.useSession();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isAdmin = session?.user?.role === "admin";
  const navigationItems = isAdmin
    ? [...baseNavigationItems, { name: "Admin", href: "/admin" }]
    : baseNavigationItems;

  const userDisplayName =
    session?.user.name && session.user.name.length > 0
      ? session.user.name
      : session?.user.email.split("@")[0] || "User";

  const userAvatar =
    session?.user.image ??
    (session?.user.email
      ? `https://avatar.vercel.sh/${encodeURIComponent(session.user.email)}`
      : "https://avatar.vercel.sh/user");

  return (
    <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container flex min-h-16 items-center mx-auto px-4 md:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-2 mr-6 shrink-0">
          <Image src={Logo} alt="Logo" className="size-9 rounded-md object-cover" />
          <span className="font-bold">LMS.</span>
        </Link>

        {/* Desktop & Tablet navigation */}
        <nav className="hidden md:flex md:flex-1 md:items-center md:justify-between">
          <div className="flex items-center gap-6">
            {navigationItems.map((item) => (
              <Link
                key={item.name}
                href={item.href}
                className="text-sm font-medium transition-colors hover:text-primary"
              >
                {item.name}
              </Link>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <ThemeToggle />

            {isPending ? null : session ? (
              <>
                <NotificationBell />
                <UserDropdown
                  email={session.user.email}
                  image={userAvatar}
                  name={userDisplayName}
                  isAdmin={isAdmin}
                />
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  className={buttonVariants({ variant: "secondary" })}
                >
                  Login
                </Link>
                <Link href="/login" className={buttonVariants()}>
                  Get started
                </Link>
              </>
            )}
          </div>
        </nav>

        {/* Mobile navigation */}
        <div className="ml-auto flex items-center gap-2 md:hidden">
          <ThemeToggle />

          {!isPending && session && (
            <>
              <NotificationBell />
              <UserDropdown
                email={session.user.email}
                image={userAvatar}
                name={userDisplayName}
                isAdmin={isAdmin}
              />
            </>
          )}

          <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
            <SheetTrigger
              render={
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="Open navigation menu"
                />
              }
            >
              <MenuIcon className="size-4" />
            </SheetTrigger>
            <SheetContent side="right" className="w-72">
              <SheetHeader className="border-b pb-4">
                <SheetTitle className="flex items-center gap-2">
                  <Image
                    src={Logo}
                    alt="Logo"
                    className="size-7 rounded-md object-cover"
                  />
                  <span>LMS.</span>
                </SheetTitle>
              </SheetHeader>

              <div className="flex flex-col gap-2 px-4 py-2">
                {navigationItems.map((item) => (
                  <Link
                    key={item.name}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className="rounded-md px-3 py-2 text-sm font-medium hover:bg-accent hover:text-accent-foreground transition-colors"
                  >
                    {item.name}
                  </Link>
                ))}

                {!isPending && !session && (
                  <div className="mt-4 flex flex-col gap-2 border-t pt-4">
                    <Link
                      href="/login"
                      onClick={() => setMobileMenuOpen(false)}
                      className={buttonVariants({
                        variant: "secondary",
                        className: "w-full",
                      })}
                    >
                      Login
                    </Link>
                    <Link
                      href="/login"
                      onClick={() => setMobileMenuOpen(false)}
                      className={buttonVariants({ className: "w-full" })}
                    >
                      Get started
                    </Link>
                  </div>
                )}
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
