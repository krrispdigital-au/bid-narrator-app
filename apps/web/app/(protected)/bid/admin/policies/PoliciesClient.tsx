"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { archivePolicy } from "@/app/actions/bid";
import {
  syncAllBankPoliciesAction,
  syncBankPoliciesAction,
} from "@/app/actions/cdr";
import { PolicyLinkForm } from "@/components/bid/admin/PolicyLinkForm";
import { toast } from "sonner";
import type { LenderPolicy, Document, CdrPolicy } from "@/lib/drizzle/schema";
import type { CDRBankConfig } from "@/lib/services/cdr/types";
import {
  Plus,
  Archive,
  Loader2,
  FileText,
  Link as LinkIcon,
  ExternalLink,
  RefreshCw,
  Globe,
  CheckCircle2,
  XCircle,
  Clock,
  Building2,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";

type PolicyWithDetails = LenderPolicy & {
  lender_name: string;
  document_filename: string;
};

type CdrPolicyWithConfig = CdrPolicy & {
  bankConfig: CDRBankConfig;
};

interface PoliciesClientProps {
  initialPolicies: PolicyWithDetails[];
  documents: Document[];
  cdrPolicies: CdrPolicyWithConfig[];
  error?: string;
}

const POLICY_TYPE_LABELS: Record<string, string> = {
  credit_guide: "Credit Guide",
  bdm_email: "BDM Email",
  niche_policy: "Niche Policy",
  product_disclosure: "Product Disclosure",
  rate_sheet: "Rate Sheet",
  other: "Other",
};

const CDR_POLICY_TYPE_LABELS: Record<string, string> = {
  overview: "Product Overview",
  terms: "Terms & Conditions",
  eligibility: "Eligibility Criteria",
  fees_and_pricing: "Fees & Pricing",
  bundle: "Bundle Information",
  application: "Application Process",
};

export function PoliciesClient({
  initialPolicies,
  documents,
  cdrPolicies: initialCdrPolicies,
  error,
}: PoliciesClientProps) {
  const router = useRouter();
  const [policies, setPolicies] = useState(initialPolicies);
  const [cdrPolicies, setCdrPolicies] = useState(initialCdrPolicies);
  const [showForm, setShowForm] = useState(false);
  const [archivingId, setArchivingId] = useState<string | null>(null);
  const [isArchiving, setIsArchiving] = useState(false);
  const [isSyncingCdr, setIsSyncingCdr] = useState(false);
  const [syncingBank, setSyncingBank] = useState<string | null>(null);

  const handleArchive = async () => {
    if (!archivingId) return;

    setIsArchiving(true);
    const result = await archivePolicy(archivingId);

    if (result.success) {
      toast.success("Policy archived");
      // Update local state
      setPolicies(
        policies.map((p) =>
          p.id === archivingId ? { ...p, is_current: false } : p
        )
      );
      router.refresh();
    } else {
      toast.error(result.error);
    }

    setIsArchiving(false);
    setArchivingId(null);
  };

  const handleFormSuccess = () => {
    setShowForm(false);
    router.refresh();
  };

  const handleSyncAllCdr = async () => {
    setIsSyncingCdr(true);
    try {
      const result = await syncAllBankPoliciesAction();
      if (result.success) {
        const totalFound = result.data.reduce((sum, r) => sum + r.policiesFound, 0);
        const totalCreated = result.data.reduce((sum, r) => sum + r.policiesCreated, 0);
        toast.success(
          `Synced ${totalFound} policies from ${result.data.length} banks (${totalCreated} new)`
        );
        router.refresh();
      } else {
        toast.error(result.error);
      }
    } catch {
      toast.error("Failed to sync CDR policies");
    } finally {
      setIsSyncingCdr(false);
    }
  };

  const handleSyncBank = async (bankId: string) => {
    setSyncingBank(bankId);
    try {
      const result = await syncBankPoliciesAction(bankId);
      if (result.success) {
        toast.success(
          `Synced ${result.data.policiesFound} policies from ${bankId.toUpperCase()}`
        );
        router.refresh();
      } else {
        toast.error(result.error);
      }
    } catch {
      toast.error(`Failed to sync ${bankId} policies`);
    } finally {
      setSyncingBank(null);
    }
  };

  if (error) {
    return (
      <div className="text-center py-8">
        <p className="text-destructive">{error}</p>
      </div>
    );
  }

  if (showForm) {
    return (
      <div>
        <Button
          variant="ghost"
          className="mb-4"
          onClick={() => setShowForm(false)}
        >
          Back to Policies
        </Button>
        <PolicyLinkForm documents={documents} onSuccess={handleFormSuccess} />
      </div>
    );
  }

  const currentPolicies = policies.filter((p) => p.is_current);
  const archivedPolicies = policies.filter((p) => !p.is_current);

  // Group CDR policies by bank
  const cdrPoliciesByBank = cdrPolicies.reduce(
    (acc, policy) => {
      if (!acc[policy.bank]) {
        acc[policy.bank] = [];
      }
      acc[policy.bank].push(policy);
      return acc;
    },
    {} as Record<string, CdrPolicyWithConfig[]>
  );

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold">Policies</h2>
          <p className="text-muted-foreground">
            Manage lender policy documents - both uploaded and CDR-sourced
          </p>
        </div>
      </div>

      <Tabs defaultValue="uploaded" className="space-y-4">
        <TabsList>
          <TabsTrigger value="uploaded" className="flex items-center gap-2">
            <FileText className="h-4 w-4" />
            Uploaded Policies ({currentPolicies.length})
          </TabsTrigger>
          <TabsTrigger value="cdr" className="flex items-center gap-2">
            <Globe className="h-4 w-4" />
            CDR Bank Policies ({cdrPolicies.length})
          </TabsTrigger>
        </TabsList>

        {/* Uploaded Policies Tab */}
        <TabsContent value="uploaded" className="space-y-4">
          <div className="flex justify-end">
            <Button onClick={() => setShowForm(true)}>
              <LinkIcon className="h-4 w-4 mr-2" />
              Link Document
            </Button>
          </div>

          {currentPolicies.length === 0 ? (
            <div className="text-center py-12 border rounded-lg bg-muted/50">
              <FileText className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
              <h3 className="text-lg font-medium mb-2">No policies linked yet</h3>
              <p className="text-muted-foreground mb-4">
                Upload documents and link them to lenders for RAG context
              </p>
              <Button onClick={() => setShowForm(true)}>
                <LinkIcon className="h-4 w-4 mr-2" />
                Link Your First Policy
              </Button>
            </div>
          ) : (
            <div className="border rounded-lg">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Lender</TableHead>
                    <TableHead>Document</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Version</TableHead>
                    <TableHead>Effective From</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {currentPolicies.map((policy) => (
                    <TableRow key={policy.id}>
                      <TableCell className="font-medium">
                        {policy.lender_name}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <FileText className="h-4 w-4 text-muted-foreground" />
                          {policy.document_filename}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">
                          {POLICY_TYPE_LABELS[policy.policy_type] ||
                            policy.policy_type}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {policy.version || (
                          <span className="text-muted-foreground">-</span>
                        )}
                      </TableCell>
                      <TableCell>
                        {formatDistanceToNow(new Date(policy.effective_from), {
                          addSuffix: true,
                        })}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setArchivingId(policy.id)}
                        >
                          <Archive className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}

          {/* Archived Policies */}
          {archivedPolicies.length > 0 && (
            <div className="space-y-4 mt-8">
              <h3 className="text-lg font-medium text-muted-foreground">
                Archived Policies
              </h3>
              <p className="text-sm text-muted-foreground">
                Archived policies are kept for audit purposes.
              </p>
              <div className="border rounded-lg opacity-75">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Lender</TableHead>
                      <TableHead>Document</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Version</TableHead>
                      <TableHead>Archived</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {archivedPolicies.map((policy) => (
                      <TableRow key={policy.id}>
                        <TableCell className="font-medium">
                          {policy.lender_name}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <FileText className="h-4 w-4 text-muted-foreground" />
                            {policy.document_filename}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary">
                            {POLICY_TYPE_LABELS[policy.policy_type] ||
                              policy.policy_type}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {policy.version || (
                            <span className="text-muted-foreground">-</span>
                          )}
                        </TableCell>
                        <TableCell>
                          {policy.effective_to
                            ? formatDistanceToNow(new Date(policy.effective_to), {
                                addSuffix: true,
                              })
                            : "-"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}
        </TabsContent>

        {/* CDR Bank Policies Tab */}
        <TabsContent value="cdr" className="space-y-4">
          <div className="flex justify-between items-center">
            <div>
              <p className="text-sm text-muted-foreground">
                Real-time policy links from Consumer Data Right (CDR) API
              </p>
            </div>
            <Button onClick={handleSyncAllCdr} disabled={isSyncingCdr}>
              {isSyncingCdr ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4 mr-2" />
              )}
              Sync All Banks
            </Button>
          </div>

          {cdrPolicies.length === 0 ? (
            <div className="text-center py-12 border rounded-lg bg-muted/50">
              <Globe className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
              <h3 className="text-lg font-medium mb-2">No CDR policies synced</h3>
              <p className="text-muted-foreground mb-4">
                Sync bank policies from the CDR API to see real-time policy links
              </p>
              <Button onClick={handleSyncAllCdr} disabled={isSyncingCdr}>
                {isSyncingCdr ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4 mr-2" />
                )}
                Sync CDR Policies
              </Button>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {Object.entries(cdrPoliciesByBank).map(([bankId, bankPolicies]) => {
                const bankConfig = bankPolicies[0]?.bankConfig;
                return (
                  <Card key={bankId}>
                    <CardHeader className="pb-2">
                      <div className="flex justify-between items-start">
                        <div>
                          <CardTitle className="text-lg flex items-center gap-2">
                            <Building2 className="h-5 w-5" />
                            {bankConfig?.name || bankId}
                          </CardTitle>
                          <CardDescription>
                            {bankPolicies.length} policy links available
                          </CardDescription>
                        </div>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleSyncBank(bankId)}
                          disabled={syncingBank === bankId}
                        >
                          {syncingBank === bankId ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <RefreshCw className="h-4 w-4" />
                          )}
                        </Button>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-2 max-h-64 overflow-y-auto">
                        {bankPolicies.slice(0, 10).map((policy) => (
                          <div
                            key={policy.id}
                            className="flex items-start justify-between gap-2 p-2 rounded-lg bg-muted/50 hover:bg-muted transition-colors"
                          >
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium truncate">
                                {policy.product_name}
                              </p>
                              <div className="flex items-center gap-2 mt-1">
                                <Badge variant="outline" className="text-xs">
                                  {CDR_POLICY_TYPE_LABELS[policy.policy_type] ||
                                    policy.policy_type}
                                </Badge>
                                {policy.last_http_status && (
                                  policy.last_http_status === "200" ? (
                                    <CheckCircle2 className="h-3 w-3 text-green-500" />
                                  ) : (
                                    <XCircle className="h-3 w-3 text-red-500" />
                                  )
                                )}
                              </div>
                            </div>
                            <Button
                              variant="ghost"
                              size="sm"
                              asChild
                              className="shrink-0"
                            >
                              <a
                                href={policy.policy_url}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                <ExternalLink className="h-4 w-4" />
                              </a>
                            </Button>
                          </div>
                        ))}
                        {bankPolicies.length > 10 && (
                          <p className="text-xs text-muted-foreground text-center pt-2">
                            +{bankPolicies.length - 10} more policies
                          </p>
                        )}
                      </div>
                      {bankPolicies[0]?.cdr_last_updated && (
                        <p className="text-xs text-muted-foreground mt-3 flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          Last updated:{" "}
                          {formatDistanceToNow(
                            new Date(bankPolicies[0].cdr_last_updated),
                            { addSuffix: true }
                          )}
                        </p>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}

          {/* CDR Disclaimer */}
          <Card className="bg-muted/30 mt-4">
            <CardContent className="pt-4">
              <p className="text-xs text-muted-foreground text-center">
                Policy links sourced via Consumer Data Right (CDR) API. Links point
                directly to bank-hosted documents. Verify current content with the
                lender before use.
              </p>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Archive Confirmation Dialog */}
      <Dialog open={!!archivingId} onOpenChange={() => setArchivingId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Archive Policy</DialogTitle>
            <DialogDescription>
              Are you sure you want to archive this policy? Archived policies
              are kept for audit purposes but won&apos;t be used in new
              narrative generation.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setArchivingId(null)}>
              Cancel
            </Button>
            <Button onClick={handleArchive} disabled={isArchiving}>
              {isArchiving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Archive
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
