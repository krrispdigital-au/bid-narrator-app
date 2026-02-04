import { getScenarioById, getActiveLenders, getNarrativeByScenarioId } from "@/app/actions/bid";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ChevronLeft,
  FileText,
  Clock,
  CheckCircle,
  XCircle,
  AlertTriangle,
  Sparkles,
  Check,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import type { RequiredFeatures } from "@/lib/drizzle/schema/client_scenarios";
import { GenerateNarrativeButton } from "./GenerateNarrativeButton";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ scenarioId: string }>;
}

const STATUS_CONFIG = {
  draft: { label: "Draft", icon: Clock, variant: "secondary" as const, color: "text-muted-foreground" },
  submitted: { label: "Ready", icon: CheckCircle, variant: "default" as const, color: "text-blue-600" },
  generating: { label: "Generating", icon: Sparkles, variant: "default" as const, color: "text-purple-600" },
  narrative_generated: { label: "Complete", icon: CheckCircle, variant: "default" as const, color: "text-green-600" },
  error: { label: "Error", icon: XCircle, variant: "destructive" as const, color: "text-destructive" },
};

const LOAN_PURPOSE_LABELS: Record<string, string> = {
  purchase_owner_occupied: "Purchase - Owner Occupied",
  purchase_investment: "Purchase - Investment",
  refinance_owner_occupied: "Refinance - Owner Occupied",
  refinance_investment: "Refinance - Investment",
  construction: "Construction",
  equity_release: "Equity Release",
  debt_consolidation: "Debt Consolidation",
};

const INCOME_TYPE_LABELS: Record<string, string> = {
  payg: "PAYG Employee",
  self_employed: "Self-Employed",
  contractor: "Contractor",
  mixed: "Mixed Income",
};

const RESIDENCY_LABELS: Record<string, string> = {
  citizen: "Australian Citizen",
  permanent_resident: "Permanent Resident",
  visa_holder: "Visa Holder",
  foreign: "Foreign National",
};

const FEATURE_LABELS: Record<keyof RequiredFeatures, string> = {
  offset_account: "Offset Account",
  redraw_facility: "Redraw Facility",
  split_loan: "Split Loan",
  portable: "Portable",
  extra_repayments: "Extra Repayments",
  repayment_holiday: "Repayment Holiday",
};

export default async function ScenarioDetailPage({ params }: PageProps) {
  const { scenarioId } = await params;

  const [scenarioResult, lendersResult, narrativeResult] = await Promise.all([
    getScenarioById(scenarioId),
    getActiveLenders(),
    getNarrativeByScenarioId(scenarioId),
  ]);

  if (!scenarioResult.success || !scenarioResult.data) {
    notFound();
  }

  const scenario = scenarioResult.data;
  const lenders = lendersResult.success ? lendersResult.data : [];
  const narrative = narrativeResult.success ? narrativeResult.data : null;

  const statusConfig = STATUS_CONFIG[scenario.status];
  const StatusIcon = statusConfig.icon;

  const selectedLenders = lenders.filter((l) =>
    scenario.selected_lender_ids.includes(l.id)
  );

  const requiredFeatures = scenario.required_features as RequiredFeatures;
  const enabledFeatures = (
    Object.keys(requiredFeatures) as (keyof RequiredFeatures)[]
  ).filter((key) => requiredFeatures[key]);

  return (
    <div className="container mx-auto px-4 py-8 max-w-4xl">
      <div className="mb-6">
        <Link href="/bid">
          <Button variant="ghost">
            <ChevronLeft className="h-4 w-4 mr-2" />
            Back to BID
          </Button>
        </Link>
      </div>

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4 mb-8">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <h1 className="text-2xl font-bold">{scenario.client_reference}</h1>
            <Badge variant={statusConfig.variant}>
              <StatusIcon className={`h-3 w-3 mr-1 ${statusConfig.color}`} />
              {statusConfig.label}
            </Badge>
          </div>
          <p className="text-muted-foreground">
            Created{" "}
            {formatDistanceToNow(new Date(scenario.created_at), {
              addSuffix: true,
            })}
          </p>
        </div>

        <div className="flex gap-2">
          {narrative ? (
            <Link href={`/bid/${scenario.id}/narrative`}>
              <Button>
                <FileText className="h-4 w-4 mr-2" />
                View Narrative
              </Button>
            </Link>
          ) : scenario.status === "submitted" ? (
            <GenerateNarrativeButton scenarioId={scenario.id} />
          ) : scenario.status === "generating" ? (
            <Button disabled>
              <Sparkles className="h-4 w-4 mr-2 animate-pulse" />
              Generating...
            </Button>
          ) : null}
        </div>
      </div>

      {/* Error Banner */}
      {scenario.status === "error" && (
        <Card className="mb-6 border-destructive bg-destructive/10">
          <CardContent className="py-4">
            <div className="flex items-center gap-3">
              <XCircle className="h-5 w-5 text-destructive" />
              <div>
                <p className="font-medium text-destructive">
                  Narrative generation failed
                </p>
                <p className="text-sm text-muted-foreground">
                  Please try again or contact support if the issue persists.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        {/* Requirements Card */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Requirements & Objectives</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-2">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Loan Purpose</span>
                <span>{LOAN_PURPOSE_LABELS[scenario.loan_purpose] || scenario.loan_purpose}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Target Amount</span>
                <span className="font-medium">
                  ${scenario.target_loan_amount.toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Loan Term</span>
                <span>{scenario.target_term_years} years</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Repayment Type</span>
                <span>
                  {scenario.repayment_preference === "pi"
                    ? "Principal & Interest"
                    : "Interest Only"}
                </span>
              </div>
            </div>

            {enabledFeatures.length > 0 && (
              <div className="pt-4 border-t">
                <p className="text-sm text-muted-foreground mb-2">Required Features</p>
                <div className="flex flex-wrap gap-2">
                  {enabledFeatures.map((feature) => (
                    <Badge key={feature} variant="secondary">
                      <Check className="h-3 w-3 mr-1" />
                      {FEATURE_LABELS[feature]}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            {scenario.future_changes && (
              <div className="pt-4 border-t">
                <p className="text-sm text-muted-foreground mb-2">Future Plans</p>
                <p className="text-sm bg-muted/50 rounded p-2">
                  {scenario.future_changes}
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Financial Card */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Financial Snapshot</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-2">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Income Type</span>
                <span>{INCOME_TYPE_LABELS[scenario.income_type]}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Annual Income</span>
                <span className="font-medium">
                  ${scenario.gross_annual_income.toLocaleString()}
                </span>
              </div>
              {scenario.employment_duration_months && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Employment Duration</span>
                  <span>
                    {scenario.employment_duration_months >= 12
                      ? `${Math.floor(scenario.employment_duration_months / 12)}+ years`
                      : `${scenario.employment_duration_months} months`}
                  </span>
                </div>
              )}
              {scenario.deposit_amount && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Deposit</span>
                  <span>${scenario.deposit_amount.toLocaleString()}</span>
                </div>
              )}
              {scenario.equity_amount && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Equity</span>
                  <span>${scenario.equity_amount.toLocaleString()}</span>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Circumstances Card */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Personal Circumstances</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-2">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Residency</span>
                <span>{RESIDENCY_LABELS[scenario.residency_status]}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Credit Issues</span>
                <span>
                  {scenario.has_credit_issues ? (
                    <Badge variant="destructive">Yes</Badge>
                  ) : (
                    <Badge variant="secondary">No</Badge>
                  )}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Urgency</span>
                <span className="capitalize">{scenario.turnaround_urgency}</span>
              </div>
            </div>

            {scenario.has_credit_issues && scenario.credit_issue_description && (
              <div className="pt-4 border-t">
                <div className="flex items-center gap-2 mb-2">
                  <AlertTriangle className="h-4 w-4 text-orange-500" />
                  <p className="text-sm text-muted-foreground">Credit Issues</p>
                </div>
                <p className="text-sm bg-orange-50 dark:bg-orange-950/30 rounded p-2">
                  {scenario.credit_issue_description}
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Lenders Card */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Selected Lenders</CardTitle>
            <CardDescription>
              {selectedLenders.length} lenders for comparison
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              {selectedLenders.map((lender) => (
                <Badge key={lender.id} variant="outline" className="py-1.5">
                  {lender.name}
                </Badge>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
