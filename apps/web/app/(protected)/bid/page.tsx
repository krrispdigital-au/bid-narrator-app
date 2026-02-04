import { getUserScenarios, getUserNarratives, getActiveLenders } from "@/app/actions/bid";
import { getCurrentUserWithRole } from "@/lib/auth";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";
import {
  Plus,
  FileText,
  ClipboardList,
  Settings,
  AlertCircle,
  CheckCircle,
  Clock,
  XCircle,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";

export const dynamic = "force-dynamic";

const STATUS_CONFIG = {
  draft: { label: "Draft", icon: Clock, variant: "secondary" as const },
  submitted: { label: "Submitted", icon: Clock, variant: "default" as const },
  generating: { label: "Generating", icon: Clock, variant: "default" as const },
  narrative_generated: { label: "Generated", icon: CheckCircle, variant: "default" as const },
  error: { label: "Error", icon: XCircle, variant: "destructive" as const },
};

export default async function BIDPage() {
  const [userResult, scenariosResult, narrativesResult, lendersResult] = await Promise.all([
    getCurrentUserWithRole(),
    getUserScenarios(),
    getUserNarratives(),
    getActiveLenders(),
  ]);

  const isAdmin = userResult?.isAdmin ?? false;
  const scenarios = scenariosResult.success ? scenariosResult.data : [];
  const narratives = narrativesResult.success ? narrativesResult.data : [];
  const lendersCount = lendersResult.success ? lendersResult.data.length : 0;

  const hasMinimumSetup = lendersCount >= 3;

  return (
    <div className="container mx-auto px-4 py-8 max-w-6xl">
      {/* Header */}
      <div className="flex justify-between items-start mb-8">
        <div>
          <h1 className="text-3xl font-bold mb-2">BID Narrator</h1>
          <p className="text-muted-foreground">
            Generate ASIC RG 273 compliant Best Interests Duty narratives
          </p>
        </div>
        <div className="flex gap-2">
          {isAdmin && (
            <Link href="/bid/admin">
              <Button variant="outline">
                <Settings className="h-4 w-4 mr-2" />
                Admin
              </Button>
            </Link>
          )}
          <Link href="/bid/new">
            <Button disabled={!hasMinimumSetup}>
              <Plus className="h-4 w-4 mr-2" />
              New Scenario
            </Button>
          </Link>
        </div>
      </div>

      {/* Setup Warning */}
      {!hasMinimumSetup && (
        <Card className="mb-6 border-orange-200 bg-orange-50 dark:border-orange-900 dark:bg-orange-950">
          <CardContent className="flex items-center gap-4 py-4">
            <AlertCircle className="h-6 w-6 text-orange-600" />
            <div className="flex-1">
              <p className="font-medium">Setup Required</p>
              <p className="text-sm text-muted-foreground">
                At least 3 lenders with products are required for BID comparisons.
                {isAdmin
                  ? " Go to Admin to add lenders and products."
                  : " Please contact an administrator to configure lenders."}
              </p>
            </div>
            {isAdmin && (
              <Link href="/bid/admin/lenders">
                <Button variant="outline" size="sm">
                  Setup Lenders
                </Button>
              </Link>
            )}
          </CardContent>
        </Card>
      )}

      {/* Stats Cards */}
      <div className="grid gap-6 md:grid-cols-3 mb-8">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Scenarios</CardTitle>
            <ClipboardList className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{scenarios.length}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Narratives Generated</CardTitle>
            <FileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{narratives.length}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Available Lenders</CardTitle>
            <CheckCircle className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{lendersCount}</div>
          </CardContent>
        </Card>
      </div>

      {/* Recent Scenarios */}
      <Card>
        <CardHeader>
          <CardTitle>Recent Scenarios</CardTitle>
          <CardDescription>
            Your client scenarios for BID narrative generation
          </CardDescription>
        </CardHeader>
        <CardContent>
          {scenarios.length === 0 ? (
            <div className="text-center py-12">
              <ClipboardList className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
              <h3 className="text-lg font-medium mb-2">No scenarios yet</h3>
              <p className="text-muted-foreground mb-4">
                Create your first client scenario to generate a BID narrative
              </p>
              <Link href="/bid/new">
                <Button disabled={!hasMinimumSetup}>
                  <Plus className="h-4 w-4 mr-2" />
                  Create Scenario
                </Button>
              </Link>
            </div>
          ) : (
            <div className="space-y-4">
              {scenarios.slice(0, 10).map((scenario) => {
                const statusConfig = STATUS_CONFIG[scenario.status];
                const StatusIcon = statusConfig.icon;
                const narrative = narratives.find(
                  (n) => n.scenario_id === scenario.id
                );

                return (
                  <div
                    key={scenario.id}
                    className="flex items-center justify-between p-4 rounded-lg border hover:bg-muted/50 transition-colors"
                  >
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-medium">
                          {scenario.client_reference}
                        </span>
                        <Badge variant={statusConfig.variant}>
                          <StatusIcon className="h-3 w-3 mr-1" />
                          {statusConfig.label}
                        </Badge>
                      </div>
                      <div className="text-sm text-muted-foreground">
                        ${scenario.target_loan_amount.toLocaleString()} •{" "}
                        {scenario.loan_purpose} •{" "}
                        {formatDistanceToNow(new Date(scenario.created_at), {
                          addSuffix: true,
                        })}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      {narrative ? (
                        <Link href={`/bid/${scenario.id}/narrative`}>
                          <Button variant="outline" size="sm">
                            <FileText className="h-4 w-4 mr-2" />
                            View Narrative
                          </Button>
                        </Link>
                      ) : scenario.status === "submitted" ? (
                        <Link href={`/bid/${scenario.id}`}>
                          <Button size="sm">Generate Narrative</Button>
                        </Link>
                      ) : (
                        <Link href={`/bid/${scenario.id}`}>
                          <Button variant="outline" size="sm">
                            View Details
                          </Button>
                        </Link>
                      )}
                    </div>
                  </div>
                );
              })}

              {scenarios.length > 10 && (
                <div className="text-center pt-4">
                  <p className="text-sm text-muted-foreground">
                    Showing 10 of {scenarios.length} scenarios
                  </p>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
