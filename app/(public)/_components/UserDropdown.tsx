import { buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useSignout } from "@/hooks/use-signout";
import {
  BookOpen,
  CircleUserRound,
  Home,
  LayoutDashboard,
  LogOut,
  ShieldCheck,
  UserCog,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";

interface iAppProps {
  name: string;
  email: string;
  image: string;
  isAdmin?: boolean;
}

export function UserDropdown({ email, name, image, isAdmin }: iAppProps) {
  const handleSignOut = useSignout();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={buttonVariants({ variant: "outline", size: "icon" })}
        aria-label="Open account menu"
      >
        <CircleUserRound size={16} strokeWidth={2} aria-hidden="true" />
      </DropdownMenuTrigger>

      <DropdownMenuContent className="min-w-52" align="end">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex items-start gap-3">
            <Image
              src={image}
              alt={name}
              width={32}
              height={32}
              unoptimized
              className="size-8 shrink-0 rounded-full object-cover"
            />
            <div className="flex min-w-0 flex-col">
              <span className="truncate text-sm font-medium text-foreground">
                {name}
              </span>
              <span className="truncate text-xs font-normal text-muted-foreground">
                {email}
              </span>
            </div>
          </DropdownMenuLabel>
        </DropdownMenuGroup>

        <DropdownMenuSeparator />

        <DropdownMenuGroup>
          <DropdownMenuItem render={<Link href="/" />}>
            <Home
              size={16}
              strokeWidth={2}
              className="opacity-60 mr-2"
              aria-hidden="true"
            />
            <span>Home</span>
          </DropdownMenuItem>

          <DropdownMenuItem render={<Link href="/courses" />}>
            <BookOpen
              size={16}
              strokeWidth={2}
              className="opacity-60 mr-2"
              aria-hidden="true"
            />
            <span>Courses</span>
          </DropdownMenuItem>

          <DropdownMenuItem render={<Link href="/dashboard" />}>
            <LayoutDashboard
              size={16}
              strokeWidth={2}
              className="opacity-60 mr-2"
              aria-hidden="true"
            />
            <span>Dashboard</span>
          </DropdownMenuItem>

          <DropdownMenuItem render={<Link href="/dashboard/profile" />}>
            <UserCog
              size={16}
              strokeWidth={2}
              className="opacity-60 mr-2"
              aria-hidden="true"
            />
            <span>Profile</span>
          </DropdownMenuItem>

          {isAdmin && (
            <DropdownMenuItem render={<Link href="/admin" />}>
              <ShieldCheck
                size={16}
                strokeWidth={2}
                className="opacity-60 mr-2"
                aria-hidden="true"
              />
              <span>Admin Panel</span>
            </DropdownMenuItem>
          )}
        </DropdownMenuGroup>

        <DropdownMenuSeparator />

        <DropdownMenuItem onClick={handleSignOut}>
          <LogOut
            size={16}
            strokeWidth={2}
            className="opacity-60 mr-2"
            aria-hidden="true"
          />
          <span>Logout</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
