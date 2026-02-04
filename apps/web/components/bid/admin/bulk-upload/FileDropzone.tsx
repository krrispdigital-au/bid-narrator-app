"use client";

import { useCallback } from "react";
import { useDropzone, type Accept } from "react-dropzone";
import { Upload, FileSpreadsheet, X } from "lucide-react";
import { cn } from "@/lib/utils";

interface FileDropzoneProps {
  onFileAccepted: (file: File) => void;
  acceptedFile: File | null;
  onClear: () => void;
  isProcessing?: boolean;
}

const ACCEPTED_FILE_TYPES: Accept = {
  "text/csv": [".csv"],
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [".xlsx"],
  "application/vnd.ms-excel": [".xls"],
};

export function FileDropzone({
  onFileAccepted,
  acceptedFile,
  onClear,
  isProcessing = false,
}: FileDropzoneProps) {
  const onDrop = useCallback(
    (acceptedFiles: File[]) => {
      if (acceptedFiles.length > 0) {
        onFileAccepted(acceptedFiles[0]);
      }
    },
    [onFileAccepted]
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: ACCEPTED_FILE_TYPES,
    maxFiles: 1,
    disabled: isProcessing,
  });

  if (acceptedFile) {
    return (
      <div className="rounded-lg border-2 border-dashed border-green-500 bg-green-50 p-6 dark:bg-green-950/20">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-green-100 p-2 dark:bg-green-900/50">
              <FileSpreadsheet className="h-6 w-6 text-green-600" />
            </div>
            <div>
              <p className="font-medium text-green-700 dark:text-green-400">
                {acceptedFile.name}
              </p>
              <p className="text-sm text-green-600/70 dark:text-green-500/70">
                {(acceptedFile.size / 1024).toFixed(1)} KB
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClear();
            }}
            className="rounded-full p-1 text-green-600 hover:bg-green-200 dark:hover:bg-green-800"
            disabled={isProcessing}
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      {...getRootProps()}
      className={cn(
        "cursor-pointer rounded-lg border-2 border-dashed p-8 text-center transition-colors",
        isDragActive
          ? "border-green-500 bg-green-50 dark:bg-green-950/20"
          : "border-muted-foreground/25 hover:border-green-500 hover:bg-green-50/50 dark:hover:bg-green-950/10",
        isProcessing && "cursor-not-allowed opacity-50"
      )}
    >
      <input {...getInputProps()} />
      <div className="flex flex-col items-center gap-3">
        <div
          className={cn(
            "rounded-full p-3",
            isDragActive
              ? "bg-green-100 dark:bg-green-900/50"
              : "bg-muted"
          )}
        >
          <Upload
            className={cn(
              "h-8 w-8",
              isDragActive ? "text-green-600" : "text-muted-foreground"
            )}
          />
        </div>
        <div>
          <p className="font-medium">
            {isDragActive ? "Drop file here" : "Drag & drop a file here"}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            or click to browse
          </p>
        </div>
        <p className="text-xs text-muted-foreground">
          Supports CSV, XLS, XLSX files
        </p>
      </div>
    </div>
  );
}
