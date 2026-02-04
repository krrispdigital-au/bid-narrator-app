"use client";

import { useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import Papa from "papaparse";
import * as XLSX from "xlsx";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { FileDropzone } from "./FileDropzone";
import {
  ColumnMapper,
  autoDetectMapping,
  type ColumnMapping,
} from "./ColumnMapper";
import {
  ImportPreviewTable,
  validateRow,
  type LenderImportRow,
} from "./ImportPreviewTable";
import { bulkCreateLenders } from "@/app/actions/bid";
import { toast } from "sonner";
import { Loader2, ArrowLeft, ArrowRight, Upload, Download } from "lucide-react";

type Step = "upload" | "map" | "preview";

interface ParsedRow {
  [key: string]: string;
}

export function BulkLenderUpload() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("upload");
  const [file, setFile] = useState<File | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Parsed data
  const [rawHeaders, setRawHeaders] = useState<string[]>([]);
  const [rawData, setRawData] = useState<ParsedRow[]>([]);
  const [mapping, setMapping] = useState<ColumnMapping>({
    name: null,
    short_name: null,
    bdm_contact_name: null,
    bdm_contact_email: null,
    bdm_contact_phone: null,
    accreditation_number: null,
    is_active: null,
  });
  const [previewRows, setPreviewRows] = useState<LenderImportRow[]>([]);

  // Parse CSV file
  const parseCSV = useCallback((fileContent: string): Promise<{ headers: string[]; data: ParsedRow[] }> => {
    return new Promise((resolve, reject) => {
      Papa.parse<ParsedRow>(fileContent, {
        header: true,
        skipEmptyLines: true,
        transformHeader: (header) => header.trim(),
        transform: (value) => (typeof value === "string" ? value.trim() : value),
        complete: (results) => {
          const headers = results.meta.fields || [];
          resolve({ headers, data: results.data });
        },
        error: (error: Error) => {
          reject(error);
        },
      });
    });
  }, []);

  // Parse Excel file
  const parseExcel = useCallback((buffer: ArrayBuffer): { headers: string[]; data: ParsedRow[] } => {
    const workbook = XLSX.read(buffer, { type: "array" });
    const sheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[sheetName];
    const jsonData = XLSX.utils.sheet_to_json<ParsedRow>(worksheet, {
      defval: "",
      raw: false,
    });

    if (jsonData.length === 0) {
      return { headers: [], data: [] };
    }

    const headers = Object.keys(jsonData[0]).map((h) => h.trim());
    const data = jsonData.map((row) => {
      const cleanedRow: ParsedRow = {};
      for (const [key, value] of Object.entries(row)) {
        cleanedRow[key.trim()] = typeof value === "string" ? value.trim() : String(value);
      }
      return cleanedRow;
    });

    return { headers, data };
  }, []);

  // Handle file selection
  const handleFileAccepted = useCallback(
    async (acceptedFile: File) => {
      setFile(acceptedFile);
      setIsProcessing(true);

      try {
        let headers: string[];
        let data: ParsedRow[];

        if (acceptedFile.name.endsWith(".csv")) {
          const text = await acceptedFile.text();
          const result = await parseCSV(text);
          headers = result.headers;
          data = result.data;
        } else {
          const buffer = await acceptedFile.arrayBuffer();
          const result = parseExcel(buffer);
          headers = result.headers;
          data = result.data;
        }

        if (headers.length === 0 || data.length === 0) {
          toast.error("File appears to be empty or has no valid data");
          setFile(null);
          return;
        }

        setRawHeaders(headers);
        setRawData(data);

        // Auto-detect column mappings
        const detectedMapping = autoDetectMapping(headers);
        setMapping(detectedMapping);

        setStep("map");
        toast.success(`Parsed ${data.length} rows from file`);
      } catch (error) {
        console.error("Parse error:", error);
        toast.error("Failed to parse file. Please check the format.");
        setFile(null);
      } finally {
        setIsProcessing(false);
      }
    },
    [parseCSV, parseExcel]
  );

  // Clear file and reset
  const handleClear = useCallback(() => {
    setFile(null);
    setRawHeaders([]);
    setRawData([]);
    setMapping({
      name: null,
      short_name: null,
      bdm_contact_name: null,
      bdm_contact_email: null,
      bdm_contact_phone: null,
      accreditation_number: null,
      is_active: null,
    });
    setPreviewRows([]);
    setStep("upload");
  }, []);

  // Apply mapping and generate preview
  const handleApplyMapping = useCallback(() => {
    if (!mapping.name || !mapping.short_name) {
      toast.error("Please map Lender Name and Short Name (required fields)");
      return;
    }

    const rows: LenderImportRow[] = rawData.map((row, index) => {
      // Parse is_active value
      let isActive = true;
      if (mapping.is_active && row[mapping.is_active]) {
        const activeVal = row[mapping.is_active].toLowerCase().trim();
        isActive = !["false", "no", "0", "inactive", "n"].includes(activeVal);
      }

      const lenderRow: LenderImportRow = {
        id: `row-${index}`,
        name: mapping.name ? row[mapping.name] || "" : "",
        short_name: mapping.short_name ? row[mapping.short_name] || "" : "",
        bdm_contact_name: mapping.bdm_contact_name
          ? row[mapping.bdm_contact_name] || ""
          : "",
        bdm_contact_email: mapping.bdm_contact_email
          ? row[mapping.bdm_contact_email] || ""
          : "",
        bdm_contact_phone: mapping.bdm_contact_phone
          ? row[mapping.bdm_contact_phone] || ""
          : "",
        accreditation_number: mapping.accreditation_number
          ? row[mapping.accreditation_number] || ""
          : "",
        is_active: isActive,
        errors: {},
      };

      // Validate the row
      lenderRow.errors = validateRow(lenderRow);

      return lenderRow;
    });

    setPreviewRows(rows);
    setStep("preview");
  }, [mapping, rawData]);

  // Update a row in preview
  const handleRowUpdate = useCallback(
    (id: string, updates: Partial<LenderImportRow>) => {
      setPreviewRows((prev) =>
        prev.map((row) => (row.id === id ? { ...row, ...updates } : row))
      );
    },
    []
  );

  // Delete a row from preview
  const handleRowDelete = useCallback((id: string) => {
    setPreviewRows((prev) => prev.filter((row) => row.id !== id));
  }, []);

  // Submit all valid rows
  const handleSubmit = useCallback(async () => {
    const validRows = previewRows.filter(
      (row) => Object.keys(row.errors).length === 0
    );

    if (validRows.length === 0) {
      toast.error("No valid rows to import. Please fix the errors first.");
      return;
    }

    setIsSubmitting(true);

    try {
      const lendersToCreate = validRows.map((row) => ({
        name: row.name.trim(),
        short_name: row.short_name.trim(),
        bdm_contact_name: row.bdm_contact_name.trim() || undefined,
        bdm_contact_email: row.bdm_contact_email.trim() || undefined,
        bdm_contact_phone: row.bdm_contact_phone.trim() || undefined,
        accreditation_number: row.accreditation_number.trim() || undefined,
        is_active: row.is_active,
      }));

      const result = await bulkCreateLenders(lendersToCreate);

      if (result.success) {
        toast.success(`Successfully imported ${result.data.created} lenders`);
        if (result.data.skipped > 0) {
          toast.info(`${result.data.skipped} duplicates were skipped`);
        }
        router.push("/bid/admin/lenders");
        router.refresh();
      } else {
        toast.error(result.error);
      }
    } catch (error) {
      console.error("Submit error:", error);
      toast.error("An unexpected error occurred");
    } finally {
      setIsSubmitting(false);
    }
  }, [previewRows, router]);

  const validCount = previewRows.filter(
    (row) => Object.keys(row.errors).length === 0
  ).length;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Bulk Lender Upload</CardTitle>
        <CardDescription>
          Import multiple lenders at once from a CSV or Excel file
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-6">
        {/* Step indicator */}
        <div className="flex items-center justify-center gap-2">
          {(["upload", "map", "preview"] as Step[]).map((s, index) => (
            <div key={s} className="flex items-center gap-2">
              <div
                className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-medium ${
                  step === s
                    ? "bg-green-500 text-white"
                    : index <
                      ["upload", "map", "preview"].indexOf(step)
                    ? "bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {index + 1}
              </div>
              <span
                className={`text-sm ${
                  step === s ? "font-medium" : "text-muted-foreground"
                }`}
              >
                {s === "upload"
                  ? "Upload"
                  : s === "map"
                  ? "Map Columns"
                  : "Preview"}
              </span>
              {index < 2 && (
                <ArrowRight className="h-4 w-4 text-muted-foreground mx-2" />
              )}
            </div>
          ))}
        </div>

        {/* Step content */}
        {step === "upload" && (
          <div className="space-y-4">
            <FileDropzone
              onFileAccepted={handleFileAccepted}
              acceptedFile={file}
              onClear={handleClear}
              isProcessing={isProcessing}
            />
            <div className="flex items-center justify-center gap-2 pt-2">
              <span className="text-sm text-muted-foreground">
                Need a starting point?
              </span>
              <Button
                variant="link"
                size="sm"
                className="text-green-600 hover:text-green-700 p-0 h-auto"
                asChild
              >
                <a href="/templates/lenders-template.csv" download>
                  <Download className="h-4 w-4 mr-1" />
                  Download CSV Template
                </a>
              </Button>
            </div>
          </div>
        )}

        {step === "map" && (
          <ColumnMapper
            csvHeaders={rawHeaders}
            mapping={mapping}
            onMappingChange={setMapping}
          />
        )}

        {step === "preview" && (
          <ImportPreviewTable
            rows={previewRows}
            onRowUpdate={handleRowUpdate}
            onRowDelete={handleRowDelete}
          />
        )}
      </CardContent>

      <CardFooter className="flex justify-between">
        <div>
          {step !== "upload" && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                if (step === "map") {
                  handleClear();
                } else if (step === "preview") {
                  setStep("map");
                }
              }}
              disabled={isSubmitting}
            >
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back
            </Button>
          )}
        </div>

        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => router.push("/bid/admin/lenders")}
            disabled={isSubmitting}
          >
            Cancel
          </Button>

          {step === "map" && (
            <Button
              type="button"
              onClick={handleApplyMapping}
              disabled={!mapping.name || !mapping.short_name}
            >
              Continue to Preview
              <ArrowRight className="h-4 w-4 ml-2" />
            </Button>
          )}

          {step === "preview" && (
            <Button
              type="button"
              onClick={handleSubmit}
              disabled={isSubmitting || validCount === 0}
              className="bg-green-600 hover:bg-green-700"
            >
              {isSubmitting && (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              )}
              <Upload className="h-4 w-4 mr-2" />
              Import {validCount} Lender{validCount !== 1 ? "s" : ""}
            </Button>
          )}
        </div>
      </CardFooter>
    </Card>
  );
}
