"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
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
import {
  createLenderProduct,
  updateLenderProduct,
  getLendersAdmin,
} from "@/app/actions/bid";
import { toast } from "sonner";
import type { LenderProduct, Lender, LenderProductFeatures } from "@/lib/drizzle/schema";
import { Loader2 } from "lucide-react";

interface ProductFormProps {
  product?: LenderProduct;
  preselectedLenderId?: string;
  onSuccess?: () => void;
}

const DEFAULT_FEATURES: LenderProductFeatures = {
  offset_account: false,
  redraw_facility: false,
  split_loan: false,
  portable: false,
  extra_repayments: false,
  repayment_holiday: false,
};

const FEATURE_LABELS: Record<keyof LenderProductFeatures, string> = {
  offset_account: "Offset Account",
  redraw_facility: "Redraw Facility",
  split_loan: "Split Loan",
  portable: "Portable",
  extra_repayments: "Extra Repayments",
  repayment_holiday: "Repayment Holiday",
};

export function ProductForm({
  product,
  preselectedLenderId,
  onSuccess,
}: ProductFormProps) {
  const router = useRouter();
  const isEditing = !!product;

  const [isLoading, setIsLoading] = useState(false);
  const [lenders, setLenders] = useState<Lender[]>([]);
  const [loadingLenders, setLoadingLenders] = useState(true);

  const [formData, setFormData] = useState({
    lender_id: product?.lender_id || preselectedLenderId || "",
    product_name: product?.product_name || "",
    interest_rate: product?.interest_rate || "",
    comparison_rate: product?.comparison_rate || "",
    application_fee: product?.application_fee || "0",
    annual_fee: product?.annual_fee || "0",
    monthly_fee: product?.monthly_fee || "0",
    discharge_fee: product?.discharge_fee || "0",
    min_loan_amount: product?.min_loan_amount || undefined,
    max_loan_amount: product?.max_loan_amount || undefined,
    max_lvr: product?.max_lvr || "",
    repayment_type: product?.repayment_type || "both",
    loan_purpose: product?.loan_purpose || "both",
    rate_type: product?.rate_type || "variable",
    features: (product?.features as LenderProductFeatures) || DEFAULT_FEATURES,
    typical_turnaround_days: product?.typical_turnaround_days || undefined,
    upfront_commission_percentage: product?.upfront_commission_percentage || "",
    trail_commission_percentage: product?.trail_commission_percentage || "",
    is_active: product?.is_active ?? true,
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

  const handleFeatureChange = (feature: keyof LenderProductFeatures, checked: boolean) => {
    setFormData({
      ...formData,
      features: {
        ...formData.features,
        [feature]: checked,
      },
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      const payload = {
        ...formData,
        min_loan_amount: formData.min_loan_amount || undefined,
        max_loan_amount: formData.max_loan_amount || undefined,
        typical_turnaround_days: formData.typical_turnaround_days || undefined,
      };

      const result = isEditing
        ? await updateLenderProduct(product.id, payload as any)
        : await createLenderProduct(payload as any);

      if (result.success) {
        toast.success(isEditing ? "Product updated" : "Product created");
        onSuccess?.();
        router.push("/bid/admin/products");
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
          <CardTitle>{isEditing ? "Edit Product" : "Add New Product"}</CardTitle>
          <CardDescription>
            {isEditing
              ? "Update loan product information"
              : "Add a new loan product for BID comparisons"}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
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

          {/* Product Name */}
          <div className="space-y-2">
            <Label htmlFor="product_name">Product Name *</Label>
            <Input
              id="product_name"
              placeholder="Standard Variable Home Loan"
              value={formData.product_name}
              onChange={(e) =>
                setFormData({ ...formData, product_name: e.target.value })
              }
              required
            />
          </div>

          {/* Rates */}
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="interest_rate">Interest Rate (%) *</Label>
              <Input
                id="interest_rate"
                placeholder="6.14"
                value={formData.interest_rate}
                onChange={(e) =>
                  setFormData({ ...formData, interest_rate: e.target.value })
                }
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="comparison_rate">Comparison Rate (%)</Label>
              <Input
                id="comparison_rate"
                placeholder="6.18"
                value={formData.comparison_rate}
                onChange={(e) =>
                  setFormData({ ...formData, comparison_rate: e.target.value })
                }
              />
            </div>
          </div>

          {/* Fees */}
          <div className="space-y-4">
            <h3 className="text-sm font-medium">Fees ($)</h3>
            <div className="grid gap-4 md:grid-cols-4">
              <div className="space-y-2">
                <Label htmlFor="application_fee">Application</Label>
                <Input
                  id="application_fee"
                  placeholder="0"
                  value={formData.application_fee}
                  onChange={(e) =>
                    setFormData({ ...formData, application_fee: e.target.value })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="annual_fee">Annual</Label>
                <Input
                  id="annual_fee"
                  placeholder="395"
                  value={formData.annual_fee}
                  onChange={(e) =>
                    setFormData({ ...formData, annual_fee: e.target.value })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="monthly_fee">Monthly</Label>
                <Input
                  id="monthly_fee"
                  placeholder="0"
                  value={formData.monthly_fee}
                  onChange={(e) =>
                    setFormData({ ...formData, monthly_fee: e.target.value })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="discharge_fee">Discharge</Label>
                <Input
                  id="discharge_fee"
                  placeholder="350"
                  value={formData.discharge_fee}
                  onChange={(e) =>
                    setFormData({ ...formData, discharge_fee: e.target.value })
                  }
                />
              </div>
            </div>
          </div>

          {/* Loan Parameters */}
          <div className="grid gap-4 md:grid-cols-3">
            <div className="space-y-2">
              <Label htmlFor="min_loan_amount">Min Loan Amount ($)</Label>
              <Input
                id="min_loan_amount"
                type="number"
                placeholder="50000"
                value={formData.min_loan_amount || ""}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    min_loan_amount: e.target.value
                      ? parseInt(e.target.value)
                      : undefined,
                  })
                }
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="max_loan_amount">Max Loan Amount ($)</Label>
              <Input
                id="max_loan_amount"
                type="number"
                placeholder="5000000"
                value={formData.max_loan_amount || ""}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    max_loan_amount: e.target.value
                      ? parseInt(e.target.value)
                      : undefined,
                  })
                }
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="max_lvr">Max LVR (%)</Label>
              <Input
                id="max_lvr"
                placeholder="80"
                value={formData.max_lvr}
                onChange={(e) =>
                  setFormData({ ...formData, max_lvr: e.target.value })
                }
              />
            </div>
          </div>

          {/* Product Types */}
          <div className="grid gap-4 md:grid-cols-3">
            <div className="space-y-2">
              <Label>Repayment Type *</Label>
              <Select
                value={formData.repayment_type}
                onValueChange={(value) =>
                  setFormData({ ...formData, repayment_type: value as any })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="pi">P&I Only</SelectItem>
                  <SelectItem value="io">Interest Only</SelectItem>
                  <SelectItem value="both">Both</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Loan Purpose *</Label>
              <Select
                value={formData.loan_purpose}
                onValueChange={(value) =>
                  setFormData({ ...formData, loan_purpose: value as any })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="owner_occupied">Owner Occupied</SelectItem>
                  <SelectItem value="investment">Investment</SelectItem>
                  <SelectItem value="both">Both</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Rate Type *</Label>
              <Select
                value={formData.rate_type}
                onValueChange={(value) =>
                  setFormData({ ...formData, rate_type: value as any })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="variable">Variable</SelectItem>
                  <SelectItem value="fixed_1yr">Fixed 1 Year</SelectItem>
                  <SelectItem value="fixed_2yr">Fixed 2 Years</SelectItem>
                  <SelectItem value="fixed_3yr">Fixed 3 Years</SelectItem>
                  <SelectItem value="fixed_5yr">Fixed 5 Years</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Features */}
          <div className="space-y-4">
            <h3 className="text-sm font-medium">Product Features</h3>
            <div className="grid gap-4 md:grid-cols-3">
              {(Object.keys(FEATURE_LABELS) as (keyof LenderProductFeatures)[]).map(
                (feature) => (
                  <div key={feature} className="flex items-center space-x-2">
                    <Checkbox
                      id={feature}
                      checked={formData.features[feature]}
                      onCheckedChange={(checked) =>
                        handleFeatureChange(feature, checked as boolean)
                      }
                    />
                    <Label htmlFor={feature} className="font-normal">
                      {FEATURE_LABELS[feature]}
                    </Label>
                  </div>
                )
              )}
            </div>
          </div>

          {/* Turnaround & Commission */}
          <div className="grid gap-4 md:grid-cols-3">
            <div className="space-y-2">
              <Label htmlFor="typical_turnaround_days">Turnaround (Days)</Label>
              <Input
                id="typical_turnaround_days"
                type="number"
                placeholder="5"
                value={formData.typical_turnaround_days || ""}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    typical_turnaround_days: e.target.value
                      ? parseInt(e.target.value)
                      : undefined,
                  })
                }
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="upfront_commission_percentage">
                Upfront Commission (%)
              </Label>
              <Input
                id="upfront_commission_percentage"
                placeholder="0.65"
                value={formData.upfront_commission_percentage}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    upfront_commission_percentage: e.target.value,
                  })
                }
              />
              <p className="text-xs text-muted-foreground">
                Used for conflict disclosure
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="trail_commission_percentage">Trail Commission (%)</Label>
              <Input
                id="trail_commission_percentage"
                placeholder="0.15"
                value={formData.trail_commission_percentage}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    trail_commission_percentage: e.target.value,
                  })
                }
              />
            </div>
          </div>

          {/* Status */}
          <div className="flex items-center justify-between rounded-lg border p-4">
            <div className="space-y-0.5">
              <Label>Active Status</Label>
              <p className="text-sm text-muted-foreground">
                Inactive products won&apos;t appear in BID comparisons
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
            onClick={() => router.push("/bid/admin/products")}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={isLoading || !formData.lender_id}>
            {isLoading && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            {isEditing ? "Update Product" : "Create Product"}
          </Button>
        </CardFooter>
      </Card>
    </form>
  );
}
