"use client";

import { useState, useMemo } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Search, Building2, Check, AlertCircle } from "lucide-react";
import type { ScenarioFormData } from "../ScenarioWizard";
import type { Lender } from "@/lib/drizzle/schema";

interface LenderSelectionStepProps {
  data: ScenarioFormData;
  errors: Record<string, string>;
  onChange: (updates: Partial<ScenarioFormData>) => void;
  lenders: Lender[];
}

export function LenderSelectionStep({
  data,
  errors,
  onChange,
  lenders,
}: LenderSelectionStepProps) {
  const [searchQuery, setSearchQuery] = useState("");

  const filteredLenders = useMemo(() => {
    if (!searchQuery.trim()) return lenders;
    const query = searchQuery.toLowerCase();
    return lenders.filter(
      (lender) =>
        lender.name.toLowerCase().includes(query) ||
        lender.short_name.toLowerCase().includes(query)
    );
  }, [lenders, searchQuery]);

  const selectedLenders = useMemo(() => {
    return lenders.filter((lender) =>
      data.selected_lender_ids.includes(lender.id)
    );
  }, [lenders, data.selected_lender_ids]);

  const toggleLender = (lenderId: string) => {
    const isSelected = data.selected_lender_ids.includes(lenderId);
    if (isSelected) {
      onChange({
        selected_lender_ids: data.selected_lender_ids.filter(
          (id) => id !== lenderId
        ),
      });
    } else {
      onChange({
        selected_lender_ids: [...data.selected_lender_ids, lenderId],
      });
    }
  };

  const selectAll = () => {
    onChange({
      selected_lender_ids: lenders.map((l) => l.id),
    });
  };

  const clearAll = () => {
    onChange({
      selected_lender_ids: [],
    });
  };

  return (
    <div className="space-y-6">
      {/* Info Banner */}
      <div className="rounded-lg bg-blue-50 p-4 dark:bg-blue-950/30">
        <div className="flex gap-3">
          <AlertCircle className="h-5 w-5 text-blue-600 dark:text-blue-400 mt-0.5" />
          <div className="space-y-1">
            <p className="text-sm font-medium text-blue-800 dark:text-blue-200">
              RG 273 Compliance Requirement
            </p>
            <p className="text-sm text-blue-700 dark:text-blue-300">
              Select at least 3 lenders for comparison. The narrative will explain
              why the recommended lender was chosen over alternatives.
            </p>
          </div>
        </div>
      </div>

      {/* Selected Count */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Label>Selected Lenders</Label>
          <Badge
            variant={data.selected_lender_ids.length >= 3 ? "default" : "secondary"}
          >
            {data.selected_lender_ids.length} of {lenders.length}
          </Badge>
          {data.selected_lender_ids.length < 3 && (
            <span className="text-sm text-muted-foreground">
              (minimum 3 required)
            </span>
          )}
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={selectAll}
            className="text-sm text-primary hover:underline"
          >
            Select All
          </button>
          <span className="text-muted-foreground">|</span>
          <button
            type="button"
            onClick={clearAll}
            className="text-sm text-primary hover:underline"
          >
            Clear
          </button>
        </div>
      </div>

      {/* Error Message */}
      {errors.selected_lender_ids && (
        <p className="text-sm text-destructive">{errors.selected_lender_ids}</p>
      )}

      {/* Selected Lenders Pills */}
      {selectedLenders.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {selectedLenders.map((lender) => (
            <Badge
              key={lender.id}
              variant="secondary"
              className="flex items-center gap-1 py-1 px-2 cursor-pointer hover:bg-destructive/20"
              onClick={() => toggleLender(lender.id)}
            >
              <span>{lender.short_name}</span>
              <span className="ml-1 text-xs">×</span>
            </Badge>
          ))}
        </div>
      )}

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Search lenders..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="pl-9"
        />
      </div>

      {/* Lender List */}
      <div className="space-y-2 max-h-[400px] overflow-y-auto rounded-lg border p-2">
        {filteredLenders.length === 0 ? (
          <div className="py-8 text-center text-muted-foreground">
            <Building2 className="mx-auto h-8 w-8 mb-2" />
            <p>No lenders found matching &quot;{searchQuery}&quot;</p>
          </div>
        ) : (
          filteredLenders.map((lender) => {
            const isSelected = data.selected_lender_ids.includes(lender.id);
            return (
              <button
                key={lender.id}
                type="button"
                onClick={() => toggleLender(lender.id)}
                className={`flex w-full items-center gap-3 rounded-lg border p-3 text-left transition-colors ${
                  isSelected
                    ? "border-primary bg-primary/5"
                    : "hover:bg-muted/50"
                }`}
              >
                <div
                  className={`flex h-5 w-5 items-center justify-center rounded border ${
                    isSelected
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-muted-foreground/30"
                  }`}
                >
                  {isSelected && <Check className="h-3 w-3" />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-medium truncate">{lender.name}</span>
                    <Badge variant="outline" className="text-xs">
                      {lender.short_name}
                    </Badge>
                  </div>
                  {lender.bdm_contact_name && (
                    <p className="text-xs text-muted-foreground truncate">
                      BDM: {lender.bdm_contact_name}
                    </p>
                  )}
                </div>
              </button>
            );
          })
        )}
      </div>

      {/* Quick Stats */}
      {data.selected_lender_ids.length >= 3 && (
        <div className="rounded-lg border bg-green-50 p-4 dark:bg-green-950/30">
          <div className="flex items-center gap-2">
            <Check className="h-5 w-5 text-green-600 dark:text-green-400" />
            <span className="font-medium text-green-800 dark:text-green-200">
              Ready for comparison
            </span>
          </div>
          <p className="mt-1 text-sm text-green-700 dark:text-green-300">
            {data.selected_lender_ids.length} lenders selected. The narrative will
            compare products from all selected lenders.
          </p>
        </div>
      )}
    </div>
  );
}
