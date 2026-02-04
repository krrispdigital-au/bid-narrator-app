"use client";

import { useEffect, useState } from "react";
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
import { getAllProductsAdmin, deleteLenderProduct } from "@/app/actions/bid";
import { ProductForm } from "@/components/bid/admin/ProductForm";
import { toast } from "sonner";
import type { LenderProduct, LenderProductFeatures } from "@/lib/drizzle/schema";
import { Plus, Pencil, Trash2, Loader2, Package } from "lucide-react";

type ProductWithLender = LenderProduct & { lender_name: string };

export default function ProductsAdminPage() {
  const router = useRouter();
  const [products, setProducts] = useState<ProductWithLender[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingProduct, setEditingProduct] = useState<LenderProduct | undefined>();
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const fetchProducts = async () => {
    setIsLoading(true);
    const result = await getAllProductsAdmin();
    if (result.success) {
      setProducts(result.data);
    } else {
      toast.error(result.error);
    }
    setIsLoading(false);
  };

  useEffect(() => {
    fetchProducts();
  }, []);

  const handleEdit = (product: ProductWithLender) => {
    setEditingProduct(product);
    setShowForm(true);
  };

  const handleDelete = async () => {
    if (!deletingId) return;

    setIsDeleting(true);
    const result = await deleteLenderProduct(deletingId);

    if (result.success) {
      toast.success("Product deleted");
      fetchProducts();
    } else {
      toast.error(result.error);
    }

    setIsDeleting(false);
    setDeletingId(null);
  };

  const handleFormSuccess = () => {
    setShowForm(false);
    setEditingProduct(undefined);
    fetchProducts();
  };

  const formatRate = (rate: string | null) => {
    if (!rate) return "-";
    return `${parseFloat(rate).toFixed(2)}%`;
  };

  const getFeatureCount = (features: LenderProductFeatures | null) => {
    if (!features) return 0;
    return Object.values(features).filter(Boolean).length;
  };

  if (showForm) {
    return (
      <div>
        <Button
          variant="ghost"
          className="mb-4"
          onClick={() => {
            setShowForm(false);
            setEditingProduct(undefined);
          }}
        >
          Back to Products
        </Button>
        <ProductForm product={editingProduct} onSuccess={handleFormSuccess} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold">Products</h2>
          <p className="text-muted-foreground">
            Manage loan products and their rates for BID comparisons
          </p>
        </div>
        <Button onClick={() => setShowForm(true)}>
          <Plus className="h-4 w-4 mr-2" />
          Add Product
        </Button>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      ) : products.length === 0 ? (
        <div className="text-center py-12 border rounded-lg bg-muted/50">
          <Package className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
          <h3 className="text-lg font-medium mb-2">No products yet</h3>
          <p className="text-muted-foreground mb-4">
            Add loan products to enable BID comparisons
          </p>
          <Button onClick={() => setShowForm(true)}>
            <Plus className="h-4 w-4 mr-2" />
            Add Your First Product
          </Button>
        </div>
      ) : (
        <div className="border rounded-lg overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Lender</TableHead>
                <TableHead>Product Name</TableHead>
                <TableHead>Interest Rate</TableHead>
                <TableHead>Comparison Rate</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Features</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {products.map((product) => (
                <TableRow key={product.id}>
                  <TableCell className="font-medium">
                    {product.lender_name}
                  </TableCell>
                  <TableCell>{product.product_name}</TableCell>
                  <TableCell>{formatRate(product.interest_rate)}</TableCell>
                  <TableCell>{formatRate(product.comparison_rate)}</TableCell>
                  <TableCell>
                    <div className="flex flex-col gap-1">
                      <Badge variant="outline" className="w-fit">
                        {product.rate_type === "variable"
                          ? "Variable"
                          : product.rate_type.replace("fixed_", "Fixed ")}
                      </Badge>
                      <span className="text-xs text-muted-foreground">
                        {product.loan_purpose === "owner_occupied"
                          ? "Owner Occ"
                          : product.loan_purpose === "investment"
                            ? "Investment"
                            : "Both"}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary">
                      {getFeatureCount(product.features as LenderProductFeatures)} features
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {product.is_active ? (
                      <Badge variant="default">Active</Badge>
                    ) : (
                      <Badge variant="secondary">Inactive</Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleEdit(product)}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setDeletingId(product.id)}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      <Dialog open={!!deletingId} onOpenChange={() => setDeletingId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Product</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete this product? This action cannot be
              undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeletingId(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleDelete}
              disabled={isDeleting}
            >
              {isDeleting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
