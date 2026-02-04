"use client";

import { useState, useCallback } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";

export interface LenderImportRow {
  id: string;
  name: string;
  short_name: string;
  bdm_contact_name: string;
  bdm_contact_email: string;
  bdm_contact_phone: string;
  accreditation_number: string;
  is_active: boolean;
  errors: {
    name?: string;
    short_name?: string;
    bdm_contact_email?: string;
  };
}

interface ImportPreviewTableProps {
  rows: LenderImportRow[];
  onRowUpdate: (id: string, updates: Partial<LenderImportRow>) => void;
  onRowDelete: (id: string) => void;
}

// Email validation regex
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateRow(row: LenderImportRow): LenderImportRow["errors"] {
  const errors: LenderImportRow["errors"] = {};

  if (!row.name.trim()) {
    errors.name = "Lender name is required";
  }

  if (!row.short_name.trim()) {
    errors.short_name = "Short name is required";
  } else if (row.short_name.length > 10) {
    errors.short_name = "Max 10 characters";
  }

  if (row.bdm_contact_email && !EMAIL_REGEX.test(row.bdm_contact_email)) {
    errors.bdm_contact_email = "Invalid email format";
  }

  return errors;
}

export function ImportPreviewTable({
  rows,
  onRowUpdate,
  onRowDelete,
}: ImportPreviewTableProps) {
  const [editingCell, setEditingCell] = useState<{
    rowId: string;
    field: string;
  } | null>(null);

  const hasErrors = rows.some((row) => Object.keys(row.errors).length > 0);
  const validCount = rows.filter((row) => Object.keys(row.errors).length === 0).length;

  const handleCellClick = useCallback((rowId: string, field: string) => {
    setEditingCell({ rowId, field });
  }, []);

  const handleCellBlur = useCallback(() => {
    setEditingCell(null);
  }, []);

  const handleCellChange = useCallback(
    (rowId: string, field: keyof LenderImportRow, value: string | boolean) => {
      const row = rows.find((r) => r.id === rowId);
      if (!row) return;

      const updatedRow = { ...row, [field]: value };
      const errors = validateRow(updatedRow);
      onRowUpdate(rowId, { [field]: value, errors });
    },
    [rows, onRowUpdate]
  );

  const renderEditableCell = (
    row: LenderImportRow,
    field: keyof Omit<LenderImportRow, "id" | "errors" | "is_active">,
    error?: string
  ) => {
    const isEditing =
      editingCell?.rowId === row.id && editingCell?.field === field;
    const value = row[field];

    if (isEditing) {
      return (
        <Input
          autoFocus
          value={value}
          onChange={(e) => handleCellChange(row.id, field, e.target.value)}
          onBlur={handleCellBlur}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === "Escape") {
              handleCellBlur();
            }
          }}
          className={cn("h-8 text-sm", error && "border-destructive")}
        />
      );
    }

    return (
      <div
        onClick={() => handleCellClick(row.id, field)}
        className={cn(
          "cursor-pointer rounded px-2 py-1 hover:bg-muted",
          error && "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-400"
        )}
        title={error || "Click to edit"}
      >
        {value || <span className="text-muted-foreground italic">Empty</span>}
        {error && (
          <span className="ml-2 text-xs text-red-500">({error})</span>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Summary */}
      <div className="flex items-center justify-between rounded-lg bg-muted/50 p-4">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium">{rows.length}</span>
            <span className="text-sm text-muted-foreground">rows total</span>
          </div>
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-green-500" />
            <span className="text-sm">{validCount} valid</span>
          </div>
          {hasErrors && (
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 text-destructive" />
              <span className="text-sm text-destructive">
                {rows.length - validCount} with errors
              </span>
            </div>
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          Click any cell to edit
        </p>
      </div>

      {/* Table */}
      <div className="rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-12">#</TableHead>
              <TableHead>Lender Name *</TableHead>
              <TableHead>Short Name *</TableHead>
              <TableHead>Contact Name</TableHead>
              <TableHead>Contact Email</TableHead>
              <TableHead>Contact Phone</TableHead>
              <TableHead>Accred #</TableHead>
              <TableHead className="w-20 text-center">Active</TableHead>
              <TableHead className="w-16">Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row, index) => {
              const hasRowErrors = Object.keys(row.errors).length > 0;
              return (
                <TableRow
                  key={row.id}
                  className={cn(
                    hasRowErrors && "bg-red-50/50 dark:bg-red-950/20"
                  )}
                >
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {index + 1}
                  </TableCell>
                  <TableCell>
                    {renderEditableCell(row, "name", row.errors.name)}
                  </TableCell>
                  <TableCell>
                    {renderEditableCell(row, "short_name", row.errors.short_name)}
                  </TableCell>
                  <TableCell>
                    {renderEditableCell(row, "bdm_contact_name")}
                  </TableCell>
                  <TableCell>
                    {renderEditableCell(
                      row,
                      "bdm_contact_email",
                      row.errors.bdm_contact_email
                    )}
                  </TableCell>
                  <TableCell>
                    {renderEditableCell(row, "bdm_contact_phone")}
                  </TableCell>
                  <TableCell>
                    {renderEditableCell(row, "accreditation_number")}
                  </TableCell>
                  <TableCell className="text-center">
                    <Switch
                      checked={row.is_active}
                      onCheckedChange={(checked) =>
                        handleCellChange(row.id, "is_active", checked)
                      }
                    />
                  </TableCell>
                  <TableCell>
                    {hasRowErrors ? (
                      <Badge variant="destructive" className="text-xs">
                        Error
                      </Badge>
                    ) : (
                      <Badge
                        variant="secondary"
                        className="bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300 text-xs"
                      >
                        Valid
                      </Badge>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
