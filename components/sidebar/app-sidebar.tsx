"use client";

import * as React from "react";

import { NavMain } from "@/components/sidebar/nav-main";
import { NavSecondary } from "@/components/sidebar/nav-secondary";
import { NavUser } from "@/components/sidebar/nav-user";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import {
  BookOpenIcon,
  ClipboardListIcon,
  GraduationCapIcon,
  HomeIcon,
  LayoutDashboardIcon,
  ListIcon,
  ShieldAlertIcon,
  UsersIcon,
} from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import Logo from "@/public/logo.jpg";

const data = {
  navMain: [
    {
      title: "Dashboard",
      url: "/admin",
      icon: <LayoutDashboardIcon />,
    },
    {
      title: "Courses",
      url: "/admin/courses",
      icon: <ListIcon />,
    },
    {
      title: "Users",
      url: "/admin/users",
      icon: <UsersIcon />,
    },
    {
      title: "Moderation",
      url: "/admin/moderation",
      icon: <ShieldAlertIcon />,
    },
    {
      title: "Audit Logs",
      url: "/admin/audit-logs",
      icon: <ClipboardListIcon />,
    },
    {
      title: "Student Portal",
      url: "/dashboard",
      icon: <GraduationCapIcon />,
    },
  ],
  navSecondary: [
    {
      title: "Browse Catalog",
      url: "/courses",
      icon: <BookOpenIcon />,
    },
    {
      title: "Back to Homepage",
      url: "/",
      icon: <HomeIcon />,
    },
  ],
};

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  return (
    <Sidebar collapsible="offcanvas" {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              className="data-[slot=sidebar-menu-button]:p-1.5!"
              render={<Link href="/" />}
            >
              <Image src={Logo} alt="Logo" className="size-5 rounded-sm" />
              <span className="text-base font-semibold">LMS.</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <NavMain items={data.navMain} />
        <NavSecondary items={data.navSecondary} className="mt-auto" />
      </SidebarContent>
      <SidebarFooter>
        <NavUser />
      </SidebarFooter>
    </Sidebar>
  );
}
