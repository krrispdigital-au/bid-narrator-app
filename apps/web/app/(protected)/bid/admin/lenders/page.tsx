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
import { getLendersAdmin, deleteLender } from "@/app/actions/bid";
import { LenderForm } from "@/components/bid/admin/LenderForm";
import { toast } from "sonner";
import type { Lender } from "@/lib/drizzle/schema";
import { Plus, Pencil, Trash2, Loader2, Building2, Upload } from "lucide-react";

export default function LendersAdminPage() {
  const router = useRouter();
  const [lenders, setLenders] = useState<Lender[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingLender, setEditingLender] = useState<Lender | undefined>();
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const fetchLenders = async () => {
    setIsLoading(true);
    const result = await getLendersAdmin();
    if (result.success) {
      setLenders(result.data);
    } else {
      toast.error(result.error);
    }
    setIsLoading(false);
  };

  useEffect(() => {
    fetchLenders();
  }, []);

  const handleEdit = (lender: Lender) => {
    setEditingLender(lender);
    setShowForm(true);
  };

  const handleDelete = async () => {
    if (!deletingId) return;

    setIsDeleting(true);
    const result = await deleteLender(deletingId);

    if (result.success) {
      toast.success("Lender deleted");
      fetchLenders();
    } else {
      toast.error(result.error);
    }

    setIsDeleting(false);
    setDeletingId(null);
  };

  const handleFormSuccess = () => {
    setShowForm(false);
    setEditingLender(undefined);
    fetchLenders();
  };

  if (showForm) {
    return (
      <div>
        <Button
          variant="ghost"
          className="mb-4"
          onClick={() => {
            setShowForm(false);
            setEditingLender(undefined);
          }}
        >
          Back to Lenders
        </Button>
        <LenderForm lender={editingLender} onSuccess={handleFormSuccess} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold">Lenders</h2>
          <p className="text-muted-foreground">
            Manage lenders available for BID comparisons
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => router.push("/bid/admin/lenders/bulk-upload")}
          >
            <Upload className="h-4 w-4 mr-2" />
            Bulk Upload
          </Button>
          <Button onClick={() => setShowForm(true)}>
            <Plus className="h-4 w-4 mr-2" />
            Add Lender
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      ) : lenders.length === 0 ? (
        <div className="text-center py-12 border rounded-lg bg-muted/50">
          <Building2 className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
          <h3 className="text-lg font-medium mb-2">No lenders yet</h3>
          <p className="text-muted-foreground mb-4">
            Add your first lender to start creating BID comparisons
          </p>
          <Button onClick={() => setShowForm(true)}>
            <Plus className="h-4 w-4 mr-2" />
            Add Your First Lender
          </Button>
        </div>
      ) : (
        <div className="border rounded-lg">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Lender Name</TableHead>
                <TableHead>Short Name</TableHead>
                <TableHead>BDM Contact</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {lenders.map((lender) => (
                <TableRow key={lender.id}>
                  <TableCell className="font-medium">{lender.name}</TableCell>
                  <TableCell>{lender.short_name}</TableCell>
                  <TableCell>
                    {lender.bdm_contact_name || (
                      <span className="text-muted-foreground">-</span>
                    )}
                  </TableCell>
                  <TableCell>
                    {lender.is_active ? (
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
                        onClick={() => handleEdit(lender)}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setDeletingId(lender.id)}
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
            <DialogTitle>Delete Lender</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete this lender? This will also delete
              all associated products and policy links. This action cannot be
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
