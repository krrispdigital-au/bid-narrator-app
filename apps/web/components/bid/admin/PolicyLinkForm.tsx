"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getLendersAdmin, linkPolicyDocument } from "@/app/actions/bid";
import { toast } from "sonner";
import type { Lender, Document } from "@/lib/drizzle/schema";
import { Loader2, FileText, AlertCircle } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";

interface PolicyLinkFormProps {
  documents: Document[];
  onSuccess?: () => void;
}

const POLICY_TYPES = [
  { value: "credit_guide", label: "Credit Guide" },
  { value: "bdm_email", label: "BDM Email" },
  { value: "niche_policy", label: "Niche Policy" },
  { value: "product_disclosure", label: "Product Disclosure" },
  { value: "rate_sheet", label: "Rate Sheet" },
  { value: "other", label: "Other" },
];

export function PolicyLinkForm({ documents, onSuccess }: PolicyLinkFormProps) {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const [lenders, setLenders] = useState<Lender[]>([]);
  const [loadingLenders, setLoadingLenders] = useState(true);

  const [formData, setFormData] = useState({
    lender_id: "",
    document_id: "",
    policy_type: "",
    version: "",
  });

  useEffect(() => {
    const fetchLenders = async () => {
      const result = await getLendersAdmin();
      if (result.success) {
        setLenders(result.data);
      }
      setLoadingLenders(false);
    };
    fetchLenders();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      const result = await linkPolicyDocument({
        lender_id: formData.lender_id,
        document_id: formData.document_id,
        policy_type: formData.policy_type,
        version: formData.version || undefined,
      });

      if (result.success) {
        toast.success("Policy linked to lender");
        onSuccess?.();
        router.push("/bid/admin/policies");
        router.refresh();
      } else {
        toast.error(result.error);
      }
    } catch (error) {
      toast.error("An unexpected error occurred");
    } finally {
      setIsLoading(false);
    }
  };

  const completedDocuments = documents.filter((d) => d.status === "completed");

  return (
    <form onSubmit={handleSubmit}>
      <Card>
        <CardHeader>
          <CardTitle>Link Policy Document</CardTitle>
          <CardDescription>
            Associate an uploaded document with a lender for RAG context.
            If a policy of the same type already exists, it will be archived.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {completedDocuments.length === 0 ? (
            <Alert>
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>
                No processed documents available. Upload documents in the{" "}
                <a href="/documents" className="underline">
                  Documents
                </a>{" "}
                section first, then link them to lenders here.
              </AlertDescription>
            </Alert>
          ) : (
            <>
              {/* Lender Selection */}
              <div className="space-y-2">
                <Label htmlFor="lender_id">Lender *</Label>
                <Select
                  value={formData.lender_id}
                  onValueChange={(value) =>
                    setFormData({ ...formData, lender_id: value })
                  }
                  disabled={loadingLenders}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select a lender" />
                  </SelectTrigger>
                  <SelectContent>
                    {lenders.map((lender) => (
                      <SelectItem key={lender.id} value={lender.id}>
                        {lender.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Document Selection */}
              <div className="space-y-2">
                <Label htmlFor="document_id">Document *</Label>
                <Select
                  value={formData.document_id}
                  onValueChange={(value) =>
                    setFormData({ ...formData, document_id: value })
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select a document" />
                  </SelectTrigger>
                  <SelectContent>
                    {completedDocuments.map((doc) => (
                      <SelectItem key={doc.id} value={doc.id}>
                        <div className="flex items-center gap-2">
                          <FileText className="h-4 w-4" />
                          {doc.original_filename}
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  Only showing documents that have been processed successfully
                </p>
              </div>

              {/* Policy Type */}
              <div className="space-y-2">
                <Label htmlFor="policy_type">Policy Type *</Label>
                <Select
                  value={formData.policy_type}
                  onValueChange={(value) =>
                    setFormData({ ...formData, policy_type: value })
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select policy type" />
                  </SelectTrigger>
                  <SelectContent>
                    {POLICY_TYPES.map((type) => (
                      <SelectItem key={type.value} value={type.value}>
                        {type.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Version */}
              <div className="space-y-2">
                <Label htmlFor="version">Version (Optional)</Label>
                <Input
                  id="version"
                  placeholder="v2.3 or 2024-01"
                  value={formData.version}
                  onChange={(e) =>
                    setFormData({ ...formData, version: e.target.value })
                  }
                />
                <p className="text-xs text-muted-foreground">
                  Helps identify policy versions during audits
                </p>
              </div>
            </>
          )}
        </CardContent>
        <CardFooter className="flex justify-between">
          <Button
            type="button"
            variant="outline"
            onClick={() => router.push("/bid/admin/policies")}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={
              isLoading ||
              !formData.lender_id ||
              !formData.document_id ||
              !formData.policy_type ||
              completedDocuments.length === 0
            }
          >
            {isLoading && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            Link Policy
          </Button>
        </CardFooter>
      </Card>
    </form>
  );
}
