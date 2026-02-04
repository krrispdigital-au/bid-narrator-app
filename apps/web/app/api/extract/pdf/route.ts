/**
 * PDF Extraction API
 *
 * Extracts content from PDFs using Gemini Vision for multimodal analysis.
 * Supports general extraction and loan document specific extraction.
 */

import { NextRequest, NextResponse } from "next/server";
import { getCurrentUserId } from "@/lib/auth";
import {
  extractPDFContent,
  analyzeLoanPolicy,
  quickExtractText,
} from "@/lib/services/pdf-extractor";

// Set max duration for PDF processing
export const maxDuration = 60;

// Max file size: 20MB (Gemini limit)
const MAX_FILE_SIZE = 20 * 1024 * 1024;

export async function POST(request: NextRequest): Promise<NextResponse> {
  try {
    const userId = await getCurrentUserId();

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const contentType = request.headers.get("content-type") || "";

    let pdfBase64: string;
    let extractionType: "general" | "loan_document" | "quick" = "general";
    let lenderName: string | undefined;

    // Handle form data (file upload) or JSON (base64)
    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const file = formData.get("file") as File | null;
      extractionType =
        (formData.get("type") as "general" | "loan_document" | "quick") ||
        "general";
      lenderName = formData.get("lenderName") as string | undefined;

      if (!file) {
        return NextResponse.json(
          { error: "No file provided" },
          { status: 400 }
        );
      }

      if (file.size > MAX_FILE_SIZE) {
        return NextResponse.json(
          { error: "File too large. Maximum size is 20MB." },
          { status: 400 }
        );
      }

      if (file.type !== "application/pdf") {
        return NextResponse.json(
          { error: "Only PDF files are supported" },
          { status: 400 }
        );
      }

      // Convert file to base64
      const arrayBuffer = await file.arrayBuffer();
      const base64 = Buffer.from(arrayBuffer).toString("base64");
      pdfBase64 = `data:application/pdf;base64,${base64}`;
    } else {
      // JSON body with base64
      const body = await request.json();
      pdfBase64 = body.pdfBase64;
      extractionType = body.type || "general";
      lenderName = body.lenderName;

      if (!pdfBase64) {
        return NextResponse.json(
          { error: "No PDF data provided" },
          { status: 400 }
        );
      }

      // Validate base64 format
      if (!pdfBase64.startsWith("data:application/pdf;base64,")) {
        return NextResponse.json(
          { error: "Invalid PDF data format. Expected base64 data URL." },
          { status: 400 }
        );
      }
    }

    console.log(`[PDF-API] Processing ${extractionType} extraction for user ${userId}`);

    let result;

    switch (extractionType) {
      case "quick":
        const text = await quickExtractText(pdfBase64);
        result = {
          success: true,
          text,
          tables: [],
          keyFindings: [],
          documentType: "unknown",
          pageCount: 1,
          confidence: text ? 0.8 : 0,
        };
        break;

      case "loan_document":
        if (!lenderName) {
          return NextResponse.json(
            { error: "lenderName is required for loan document extraction" },
            { status: 400 }
          );
        }
        result = await analyzeLoanPolicy(pdfBase64, lenderName);
        break;

      default:
        result = await extractPDFContent(pdfBase64, "general");
    }

    return NextResponse.json(result);
  } catch (error) {
    console.error("[PDF-API] Extraction error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Failed to extract PDF",
        success: false,
      },
      { status: 500 }
    );
  }
}
