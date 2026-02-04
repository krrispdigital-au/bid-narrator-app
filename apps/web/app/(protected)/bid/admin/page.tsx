import { getBIDStatsForAdmin } from "@/app/actions/bid";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Building2,
  Package,
  FileText,
  ClipboardList,
  FileCheck,
  CheckCircle,
} from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

async function BIDAdminStats() {
  const result = await getBIDStatsForAdmin();

  if (!result.success) {
    return (
      <div className="text-center py-8">
        <p className="text-destructive">Failed to load BID statistics</p>
      </div>
    );
  }

  const {
    totalLenders,
    activeLenders,
    totalProducts,
    totalPolicies,
    totalScenarios,
    totalNarratives,
  } = result.data;

  return (
    <div className="space-y-6">
      {/* Quick Actions */}
      <div className="flex gap-4 flex-wrap">
        <Link href="/bid/admin/lenders">
          <Button>
            <Building2 className="h-4 w-4 mr-2" />
            Manage Lenders
          </Button>
        </Link>
        <Link href="/bid/admin/products">
          <Button variant="outline">
            <Package className="h-4 w-4 mr-2" />
            Manage Products
          </Button>
        </Link>
        <Link href="/bid/admin/policies">
          <Button variant="outline">
            <FileText className="h-4 w-4 mr-2" />
            Manage Policies
          </Button>
        </Link>
      </div>

      {/* Lender Stats */}
      <div className="grid gap-6 md:grid-cols-2">
        <Card className="hover:shadow-md transition-shadow">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Lenders</CardTitle>
            <Building2 className="h-4 w-4 text-blue-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-blue-600">{totalLenders}</div>
            <p className="text-xs text-muted-foreground">
              {activeLenders} active
            </p>
          </CardContent>
        </Card>

        <Card className="hover:shadow-md transition-shadow">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Products</CardTitle>
            <Package className="h-4 w-4 text-purple-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-purple-600">
              {totalProducts}
            </div>
            <p className="text-xs text-muted-foreground">
              Loan products configured
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Policy & Usage Stats */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card className="hover:shadow-md transition-shadow">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Active Policies</CardTitle>
            <FileText className="h-4 w-4 text-green-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">
              {totalPolicies}
            </div>
            <p className="text-xs text-muted-foreground">
              Current policy documents
            </p>
          </CardContent>
        </Card>

        <Card className="hover:shadow-md transition-shadow">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Scenarios Created</CardTitle>
            <ClipboardList className="h-4 w-4 text-orange-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-orange-600">
              {totalScenarios}
            </div>
            <p className="text-xs text-muted-foreground">All users combined</p>
          </CardContent>
        </Card>

        <Card className="hover:shadow-md transition-shadow">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              Narratives Generated
            </CardTitle>
            <FileCheck className="h-4 w-4 text-teal-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-teal-600">
              {totalNarratives}
            </div>
            <p className="text-xs text-muted-foreground">BID documents created</p>
          </CardContent>
        </Card>
      </div>

      {/* Setup Checklist */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Setup Checklist</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              {totalLenders > 0 ? (
                <CheckCircle className="h-5 w-5 text-green-600" />
              ) : (
                <div className="h-5 w-5 rounded-full border-2 border-muted-foreground" />
              )}
              <span className={totalLenders > 0 ? "text-muted-foreground" : ""}>
                Add at least one lender
              </span>
            </div>
            <div className="flex items-center gap-3">
              {totalProducts >= 3 ? (
                <CheckCircle className="h-5 w-5 text-green-600" />
              ) : (
                <div className="h-5 w-5 rounded-full border-2 border-muted-foreground" />
              )}
              <span className={totalProducts >= 3 ? "text-muted-foreground" : ""}>
                Add at least 3 loan products (minimum for BID comparison)
              </span>
            </div>
            <div className="flex items-center gap-3">
              {totalPolicies > 0 ? (
                <CheckCircle className="h-5 w-5 text-green-600" />
              ) : (
                <div className="h-5 w-5 rounded-full border-2 border-muted-foreground" />
              )}
              <span className={totalPolicies > 0 ? "text-muted-foreground" : ""}>
                Upload policy documents for RAG context (optional but recommended)
              </span>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function BIDAdminDashboard() {
  return <BIDAdminStats />;
}
