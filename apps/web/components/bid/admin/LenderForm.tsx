"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { createLender, updateLender } from "@/app/actions/bid";
import { toast } from "sonner";
import type { Lender } from "@/lib/drizzle/schema";
import { Loader2 } from "lucide-react";

interface LenderFormProps {
  lender?: Lender;
  onSuccess?: () => void;
}

export function LenderForm({ lender, onSuccess }: LenderFormProps) {
  const router = useRouter();
  const isEditing = !!lender;

  const [isLoading, setIsLoading] = useState(false);
  const [formData, setFormData] = useState({
    name: lender?.name || "",
    short_name: lender?.short_name || "",
    bdm_contact_name: lender?.bdm_contact_name || "",
    bdm_contact_email: lender?.bdm_contact_email || "",
    bdm_contact_phone: lender?.bdm_contact_phone || "",
    accreditation_number: lender?.accreditation_number || "",
    is_active: lender?.is_active ?? true,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      const result = isEditing
        ? await updateLender(lender.id, formData)
        : await createLender(formData);

      if (result.success) {
        toast.success(isEditing ? "Lender updated" : "Lender created");
        onSuccess?.();
        router.push("/bid/admin/lenders");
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

  return (
    <form onSubmit={handleSubmit}>
      <Card>
        <CardHeader>
          <CardTitle>{isEditing ? "Edit Lender" : "Add New Lender"}</CardTitle>
          <CardDescription>
            {isEditing
              ? "Update lender information"
              : "Add a new lender to the system for BID comparisons"}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Basic Info */}
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="name">Lender Name *</Label>
              <Input
                id="name"
                placeholder="Commonwealth Bank of Australia"
                value={formData.name}
                onChange={(e) =>
                  setFormData({ ...formData, name: e.target.value })
                }
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="short_name">Short Name *</Label>
              <Input
                id="short_name"
                placeholder="CBA"
                value={formData.short_name}
                onChange={(e) =>
                  setFormData({ ...formData, short_name: e.target.value })
                }
                maxLength={10}
                required
              />
              <p className="text-xs text-muted-foreground">
                Used in comparison tables (max 10 chars)
              </p>
            </div>
          </div>

          {/* BDM Contact */}
          <div className="space-y-4">
            <h3 className="text-sm font-medium">BDM Contact (Optional)</h3>
            <div className="grid gap-4 md:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="bdm_contact_name">Contact Name</Label>
                <Input
                  id="bdm_contact_name"
                  placeholder="John Smith"
                  value={formData.bdm_contact_name}
                  onChange={(e) =>
                    setFormData({ ...formData, bdm_contact_name: e.target.value })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="bdm_contact_email">Contact Email</Label>
                <Input
                  id="bdm_contact_email"
                  type="email"
                  placeholder="john.smith@bank.com.au"
                  value={formData.bdm_contact_email}
                  onChange={(e) =>
                    setFormData({ ...formData, bdm_contact_email: e.target.value })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="bdm_contact_phone">Contact Phone</Label>
                <Input
                  id="bdm_contact_phone"
                  placeholder="0412 345 678"
                  value={formData.bdm_contact_phone}
                  onChange={(e) =>
                    setFormData({ ...formData, bdm_contact_phone: e.target.value })
                  }
                />
              </div>
            </div>
          </div>

          {/* Accreditation */}
          <div className="space-y-2">
            <Label htmlFor="accreditation_number">Accreditation Number</Label>
            <Input
              id="accreditation_number"
              placeholder="ACC123456"
              value={formData.accreditation_number}
              onChange={(e) =>
                setFormData({ ...formData, accreditation_number: e.target.value })
              }
            />
          </div>

          {/* Status */}
          <div className="flex items-center justify-between rounded-lg border p-4">
            <div className="space-y-0.5">
              <Label>Active Status</Label>
              <p className="text-sm text-muted-foreground">
                Inactive lenders won&apos;t appear in BID comparisons
              </p>
            </div>
            <Switch
              checked={formData.is_active}
              onCheckedChange={(checked: boolean) =>
                setFormData({ ...formData, is_active: checked })
              }
            />
          </div>
        </CardContent>
        <CardFooter className="flex justify-between">
          <Button
            type="button"
            variant="outline"
            onClick={() => router.push("/bid/admin/lenders")}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={isLoading}>
            {isLoading && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            {isEditing ? "Update Lender" : "Create Lender"}
          </Button>
        </CardFooter>
      </Card>
    </form>
  );
}
