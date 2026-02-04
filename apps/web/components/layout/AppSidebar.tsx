"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Sidebar,
  SidebarHeader,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarMenu,
  SidebarMenuItem,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";
import {
  Clock,
  User,
  LogIn,
  Menu,
  ChevronLeft,
  PanelLeftIcon,
  MessageCirclePlus,
  Database,
  BarChart3,
  FileText,
  Building2,
  Package,
  FileCheck,
  HeartPulse,
} from "lucide-react";
import Logo from "@/components/Logo";
import { LogoutButton } from "@/components/auth/LogoutButton";
import { useUser } from "@/contexts/UserContext";
import { Button } from "@/components/ui/button";
import { SidebarThemeSwitcher } from "@/components/SidebarThemeSwitcher";
import { UsageTracker } from "@/components/chat/UsageTracker";

export default function AppSidebar() {
  const pathname = usePathname();
  const { open, isMobile, toggleSidebar } = useSidebar();
  const { id: userId, role: userRole } = useUser();

  // Build navigation items based on user role
  const userNavItems = [
    { href: "/bid", label: "BID Narrator", icon: FileText },
    { href: "/chat", label: "Chat", icon: MessageCirclePlus },
    { href: "/documents", label: "Documents", icon: Database },
    { href: "/history", label: "History", icon: Clock },
    { href: "/profile", label: "Profile", icon: User },
  ];

  const adminNavItems = [
    { href: "/admin/dashboard", label: "Admin Dashboard", icon: BarChart3 },
  ];

  const bidAdminNavItems = [
    { href: "/bid/admin/lenders", label: "Lenders", icon: Building2 },
    { href: "/bid/admin/products", label: "Products", icon: Package },
    { href: "/bid/admin/policies", label: "Policies", icon: FileCheck },
    { href: "/bid/admin/bank-health", label: "Bank Health", icon: HeartPulse },
  ];

  const renderContentAsOpen = open || isMobile;

  const handleNavClick = () => {
    // On mobile, collapse the sidebar when a nav item is clicked
    if (isMobile) {
      toggleSidebar();
    }
  };

  const handleChatClick = (e: React.MouseEvent) => {
    e.preventDefault();
    handleNavClick();

    // Force hard navigation to ensure complete state reset
    // This bypasses React caching and guarantees fresh data
    window.location.href = "/chat";
  };

  const getLinkClasses = (href: string) => {
    let isActive = false;

    if (href === "/bid") {
      // BID Narrator main link - active for /bid but not /bid/admin/*
      isActive = pathname === "/bid" || (pathname.startsWith("/bid/") && !pathname.startsWith("/bid/admin"));
    } else if (href.startsWith("/bid/admin/")) {
      // BID Admin links - exact match
      isActive = pathname === href || pathname.startsWith(href + "/");
    } else if (href === "/chat") {
      isActive = pathname.startsWith("/chat");
    } else if (href === "/documents") {
      isActive = pathname.startsWith("/documents");
    } else if (href === "/admin/dashboard") {
      isActive = pathname === "/admin/dashboard";
    } else {
      isActive = pathname === href;
    }

    return cn(
      "flex items-center w-full rounded-md text-base font-medium transition-colors",
      isActive
        ? "bg-primary text-primary-foreground"
        : "text-muted-foreground hover:bg-muted",
      renderContentAsOpen ? "px-3 py-2" : "h-9 w-9 justify-center p-0",
    );
  };

  return (
    <Sidebar collapsible="icon" className="border-r bg-sidebar">
      <SidebarHeader
        className={cn(
          "flex items-center gap-2 h-14 border-b",
          renderContentAsOpen
            ? "flex-row justify-between px-4"
            : "justify-center px-2",
        )}
      >
        {/* Only show logo when expanded */}
        {renderContentAsOpen && <Logo className="pl-2" />}

        {/* Desktop collapse button */}
        {!isMobile && (
          <SidebarTrigger
            aria-label={open ? "Collapse sidebar" : "Expand sidebar"}
            aria-expanded={open}
            className="p-1 rounded-md hover:bg-muted transition-colors"
          >
            {open ? (
              <ChevronLeft className="h-5 w-5" />
            ) : (
              <Menu className="h-5 w-5" />
            )}
          </SidebarTrigger>
        )}

        {/* Mobile close button - only show on mobile when sidebar is open */}
        {isMobile && (
          <Button
            variant="ghost"
            size="icon"
            className="p-1 h-auto w-auto"
            onClick={() => toggleSidebar()}
          >
            <PanelLeftIcon className="h-6 w-6" />
            <span className="sr-only">Close sidebar</span>
          </Button>
        )}
      </SidebarHeader>
      <SidebarContent className="flex-grow p-2 flex flex-col">
        {/* User Navigation */}
        <SidebarGroup>
          <SidebarMenu className="space-y-1">
            {userNavItems.map((item) => (
              <SidebarMenuItem
                key={item.href}
                className={cn(
                  "flex justify-center",
                  renderContentAsOpen && "px-2",
                )}
              >
                <Link
                  href={item.href}
                  className={getLinkClasses(item.href)}
                  onClick={
                    item.href === "/chat" ? handleChatClick : handleNavClick
                  }
                >
                  <item.icon
                    className={cn(
                      renderContentAsOpen ? "h-6 w-6 mr-3" : "h-5 w-5",
                    )}
                  />
                  {renderContentAsOpen && <span>{item.label}</span>}
                </Link>
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
        </SidebarGroup>

        {/* Admin Navigation - only shown for admins */}
        {userRole === "admin" && (
          <>
            {renderContentAsOpen && (
              <div className="px-4 py-2">
                <div className="border-t dark:border-muted" />
              </div>
            )}
            <SidebarGroup>
              {renderContentAsOpen && (
                <div className="px-4 pb-1 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  Admin
                </div>
              )}
              <SidebarMenu className="space-y-1">
                {adminNavItems.map((item) => (
                  <SidebarMenuItem
                    key={item.href}
                    className={cn(
                      "flex justify-center",
                      renderContentAsOpen && "px-2",
                    )}
                  >
                    <Link
                      href={item.href}
                      className={getLinkClasses(item.href)}
                      onClick={handleNavClick}
                    >
                      <item.icon
                        className={cn(
                          renderContentAsOpen ? "h-6 w-6 mr-3" : "h-5 w-5",
                        )}
                      />
                      {renderContentAsOpen && <span>{item.label}</span>}
                    </Link>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroup>

            {/* BID Admin Navigation */}
            <SidebarGroup>
              {renderContentAsOpen && (
                <div className="px-4 pb-1 pt-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  BID Admin
                </div>
              )}
              <SidebarMenu className="space-y-1">
                {bidAdminNavItems.map((item) => (
                  <SidebarMenuItem
                    key={item.href}
                    className={cn(
                      "flex justify-center",
                      renderContentAsOpen && "px-2",
                    )}
                  >
                    <Link
                      href={item.href}
                      className={getLinkClasses(item.href)}
                      onClick={handleNavClick}
                    >
                      <item.icon
                        className={cn(
                          renderContentAsOpen ? "h-6 w-6 mr-3" : "h-5 w-5",
                        )}
                      />
                      {renderContentAsOpen && <span>{item.label}</span>}
                    </Link>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroup>
          </>
        )}

        {/* Spacer to push usage tracker to bottom */}
        <div className="flex-grow" />

        {/* Usage Tracker - show for all authenticated users when expanded, positioned at bottom */}
        {renderContentAsOpen && userId && (
          <div className="px-2 pb-2">
            <UsageTracker />
          </div>
        )}
      </SidebarContent>
      <SidebarFooter className="py-4 border-t flex flex-col space-y-2">
        {/* Theme switcher */}
        <div
          className={cn(
            "flex w-full",
            renderContentAsOpen ? "justify-start px-3" : "justify-center",
          )}
        >
          <SidebarThemeSwitcher />
        </div>

        {/* Logout/Login */}
        {userId ? (
          renderContentAsOpen ? (
            <LogoutButton />
          ) : (
            <div className="flex justify-center">
              <LogoutButton variant="icon" />
            </div>
          )
        ) : (
          <Link href="/auth/login" className="w-full">
            <Button
              variant="ghost"
              className={cn(
                "flex items-center transition-colors",
                renderContentAsOpen
                  ? "w-full justify-start px-3"
                  : "h-9 w-9 justify-center mx-auto rounded-md text-muted-foreground hover:bg-muted",
              )}
            >
              <LogIn
                className={cn(renderContentAsOpen ? "h-5 w-5 mr-3" : "h-5 w-5")}
              />
              {renderContentAsOpen && "Login"}
              {!renderContentAsOpen && <span className="sr-only">Login</span>}
            </Button>
          </Link>
        )}
      </SidebarFooter>
    </Sidebar>
  );
}
