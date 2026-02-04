// Force dynamic rendering to prevent static generation issues with authentication
export const dynamic = "force-dynamic";

import { requireAdminAccess } from "@/lib/auth";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Building2, Package, FileText, LayoutDashboard } from "lucide-react";

const NAV_ITEMS = [
  { href: "/bid/admin", label: "Dashboard", icon: LayoutDashboard },
  { href: "/bid/admin/lenders", label: "Lenders", icon: Building2 },
  { href: "/bid/admin/products", label: "Products", icon: Package },
  { href: "/bid/admin/policies", label: "Policies", icon: FileText },
];

export default async function BIDAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Ensure only admins can access anything under /bid/admin
  await requireAdminAccess();

  return (
    <div className="container mx-auto px-4 py-8 max-w-6xl">
      {/* Header */}
      <div className="mb-6">
        <Link href="/bid">
          <Button variant="ghost" size="sm" className="mb-4">
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to BID Narrator
          </Button>
        </Link>
        <h1 className="text-3xl font-bold">BID Admin</h1>
        <p className="text-muted-foreground">
          Manage lenders, products, and policy documents for BID narrative generation.
        </p>
      </div>

      {/* Navigation Tabs */}
      <nav className="flex gap-2 mb-8 border-b pb-4">
        {NAV_ITEMS.map((item) => (
          <Link key={item.href} href={item.href}>
            <Button variant="ghost" className="gap-2">
              <item.icon className="h-4 w-4" />
              {item.label}
            </Button>
          </Link>
        ))}
      </nav>

      {/* Content */}
      {children}
    </div>
  );
}
