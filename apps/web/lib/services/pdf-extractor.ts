/**
 * PDF Extraction Service
 *
 * Uses Gemini's multimodal capabilities to extract and analyze content from PDFs.
 * Supports text extraction, table detection, and image analysis.
 */

import { generateText } from "ai";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { env } from "@/lib/env";

// Create Google AI provider instance
const google = createGoogleGenerativeAI({
  apiKey: env.GEMINI_API_KEY,
});

// Model for PDF analysis - using Gemini with vision capabilities
const PDF_ANALYSIS_MODEL = "gemini-2.0-flash";

/**
 * PDF extraction result
 */
export interface PDFExtractionResult {
  success: boolean;
  text: string;
  tables: ExtractedTable[];
  keyFindings: string[];
  documentType: string;
  pageCount: number;
  confidence: number;
  error?: string;
}

/**
 * Extracted table from PDF
 */
export interface ExtractedTable {
  title: string;
  headers: string[];
  rows: string[][];
  context: string;
}

/**
 * Mortgage/Loan specific extraction
 */
export interface LoanDocumentExtraction extends PDFExtractionResult {
  lenderName?: string;
  productName?: string;
  interestRate?: string;
  comparisonRate?: string;
  fees?: {
    application?: string;
    annual?: string;
    monthly?: string;
    discharge?: string;
  };
  loanFeatures?: string[];
  eligibilityCriteria?: string[];
  keyTerms?: string[];
}

/**
 * Convert a file to base64 data URL
 */
export async function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      resolve(result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

/**
 * Extract content from a PDF using Gemini Vision
 *
 * @param pdfBase64 - Base64 encoded PDF data URL (data:application/pdf;base64,...)
 * @param extractionType - Type of extraction to perform
 */
export async function extractPDFContent(
  pdfBase64: string,
  extractionType: "general" | "loan_document" = "general"
): Promise<PDFExtractionResult | LoanDocumentExtraction> {
  console.log(`[PDF-EXTRACT] Starting ${extractionType} extraction...`);

  const systemPrompt =
    extractionType === "loan_document"
      ? LOAN_DOCUMENT_SYSTEM_PROMPT
      : GENERAL_EXTRACTION_SYSTEM_PROMPT;

  try {
    const result = await generateText({
      model: google(PDF_ANALYSIS_MODEL),
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: systemPrompt,
            },
            {
              type: "file",
              data: pdfBase64,
              mediaType: "application/pdf",
            },
          ],
        },
      ],
      temperature: 0.1, // Low temperature for accurate extraction
      maxOutputTokens: 8192,
    });

    // Parse the structured response
    const parsed = parseExtractionResponse(result.text, extractionType);
    console.log(`[PDF-EXTRACT] Extraction complete, confidence: ${parsed.confidence}`);

    return parsed;
  } catch (error) {
    console.error("[PDF-EXTRACT] Extraction failed:", error);
    return {
      success: false,
      text: "",
      tables: [],
      keyFindings: [],
      documentType: "unknown",
      pageCount: 0,
      confidence: 0,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
}

/**
 * Extract content from multiple PDF pages/images
 */
export async function extractFromImages(
  imageBase64Array: string[],
  context: string = ""
): Promise<PDFExtractionResult> {
  console.log(`[PDF-EXTRACT] Extracting from ${imageBase64Array.length} images...`);

  const imageContent = imageBase64Array.map((img) => ({
    type: "image" as const,
    image: img,
  }));

  try {
    const result = await generateText({
      model: google(PDF_ANALYSIS_MODEL),
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: `${GENERAL_EXTRACTION_SYSTEM_PROMPT}\n\nAdditional context: ${context}`,
            },
            ...imageContent,
          ],
        },
      ],
      temperature: 0.1,
      maxOutputTokens: 8192,
    });

    return parseExtractionResponse(result.text, "general");
  } catch (error) {
    console.error("[PDF-EXTRACT] Image extraction failed:", error);
    return {
      success: false,
      text: "",
      tables: [],
      keyFindings: [],
      documentType: "unknown",
      pageCount: imageBase64Array.length,
      confidence: 0,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
}

/**
 * Analyze a loan policy document for BID comparison
 */
export async function analyzeLoanPolicy(
  pdfBase64: string,
  lenderName: string
): Promise<LoanDocumentExtraction> {
  console.log(`[PDF-EXTRACT] Analyzing loan policy for ${lenderName}...`);

  const prompt = `You are analyzing a loan policy document from ${lenderName}.
Extract all relevant information for mortgage broker comparison (Best Interests Duty compliance).

${LOAN_DOCUMENT_SYSTEM_PROMPT}

Focus on:
1. Product names and types
2. Interest rates (variable, fixed, comparison rates)
3. All fees (application, annual, monthly, discharge, early repayment)
4. Loan features (offset, redraw, split loans, extra repayments)
5. Eligibility criteria
6. Key terms and conditions
7. Commission structures if disclosed

Return the data as a structured JSON object.`;

  try {
    const result = await generateText({
      model: google(PDF_ANALYSIS_MODEL),
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: prompt },
            { type: "file", data: pdfBase64, mediaType: "application/pdf" },
          ],
        },
      ],
      temperature: 0.1,
      maxOutputTokens: 8192,
    });

    const parsed = parseExtractionResponse(
      result.text,
      "loan_document"
    ) as LoanDocumentExtraction;
    parsed.lenderName = lenderName;

    return parsed;
  } catch (error) {
    console.error("[PDF-EXTRACT] Loan policy analysis failed:", error);
    return {
      success: false,
      text: "",
      tables: [],
      keyFindings: [],
      documentType: "loan_policy",
      pageCount: 0,
      confidence: 0,
      lenderName,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
}

// ============================================================
// System Prompts
// ============================================================

const GENERAL_EXTRACTION_SYSTEM_PROMPT = `You are a document analysis expert. Extract all content from this PDF document.

Your response MUST be a valid JSON object with this structure:
{
  "success": true,
  "text": "Full extracted text content",
  "tables": [
    {
      "title": "Table title or description",
      "headers": ["Column1", "Column2"],
      "rows": [["Row1Col1", "Row1Col2"], ["Row2Col1", "Row2Col2"]],
      "context": "Brief description of what this table contains"
    }
  ],
  "keyFindings": ["Key finding 1", "Key finding 2"],
  "documentType": "Type of document (e.g., policy, contract, report)",
  "pageCount": 1,
  "confidence": 0.95
}

Rules:
1. Extract ALL text content, preserving structure where possible
2. Identify and extract ALL tables with proper headers and rows
3. List key findings or important points
4. Estimate confidence (0-1) based on text clarity
5. Respond ONLY with the JSON object, no markdown code blocks`;

const LOAN_DOCUMENT_SYSTEM_PROMPT = `You are a mortgage document analysis expert specializing in Australian home loans.
Extract all relevant information for Best Interests Duty (BID) compliance comparison.

Your response MUST be a valid JSON object with this structure:
{
  "success": true,
  "text": "Full extracted text",
  "tables": [...],
  "keyFindings": [...],
  "documentType": "loan_policy",
  "pageCount": 1,
  "confidence": 0.95,
  "lenderName": "Lender name if found",
  "productName": "Product name",
  "interestRate": "X.XX%",
  "comparisonRate": "X.XX%",
  "fees": {
    "application": "$XXX",
    "annual": "$XXX",
    "monthly": "$XX",
    "discharge": "$XXX"
  },
  "loanFeatures": ["Offset account", "Redraw facility", ...],
  "eligibilityCriteria": ["Minimum income $XX,XXX", ...],
  "keyTerms": ["Maximum LVR 80%", ...]
}

Rules:
1. Extract exact rates and fees - don't estimate
2. Note if information is "Not specified" rather than guessing
3. Focus on information relevant for loan comparison
4. Include any commission/broker payment information if disclosed
5. Respond ONLY with the JSON object, no markdown code blocks`;

// ============================================================
// Response Parser
// ============================================================

function parseExtractionResponse(
  response: string,
  extractionType: "general" | "loan_document"
): PDFExtractionResult | LoanDocumentExtraction {
  try {
    // Try to extract JSON from response (handle markdown code blocks)
    let jsonStr = response;
    const jsonMatch = response.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (jsonMatch) {
      jsonStr = jsonMatch[1].trim();
    }

    // Clean up any trailing content after JSON
    const lastBrace = jsonStr.lastIndexOf("}");
    if (lastBrace !== -1) {
      jsonStr = jsonStr.substring(0, lastBrace + 1);
    }

    const parsed = JSON.parse(jsonStr);

    // Ensure required fields exist
    const result: PDFExtractionResult = {
      success: parsed.success ?? true,
      text: parsed.text || "",
      tables: parsed.tables || [],
      keyFindings: parsed.keyFindings || [],
      documentType: parsed.documentType || "unknown",
      pageCount: parsed.pageCount || 1,
      confidence: parsed.confidence || 0.5,
    };

    if (extractionType === "loan_document") {
      return {
        ...result,
        lenderName: parsed.lenderName,
        productName: parsed.productName,
        interestRate: parsed.interestRate,
        comparisonRate: parsed.comparisonRate,
        fees: parsed.fees,
        loanFeatures: parsed.loanFeatures,
        eligibilityCriteria: parsed.eligibilityCriteria,
        keyTerms: parsed.keyTerms,
      } as LoanDocumentExtraction;
    }

    return result;
  } catch (error) {
    console.error("[PDF-EXTRACT] Failed to parse response:", error);
    console.error("[PDF-EXTRACT] Raw response:", response.substring(0, 500));

    return {
      success: false,
      text: response, // Return raw response as text fallback
      tables: [],
      keyFindings: [],
      documentType: "unknown",
      pageCount: 0,
      confidence: 0,
      error: "Failed to parse extraction response",
    };
  }
}

/**
 * Quick text-only extraction (faster, less detailed)
 */
export async function quickExtractText(pdfBase64: string): Promise<string> {
  try {
    const result = await generateText({
      model: google(PDF_ANALYSIS_MODEL),
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: "Extract all text from this PDF. Return only the extracted text, no formatting or analysis.",
            },
            { type: "file", data: pdfBase64, mediaType: "application/pdf" },
          ],
        },
      ],
      temperature: 0,
      maxOutputTokens: 8192,
    });

    return result.text;
  } catch (error) {
    console.error("[PDF-EXTRACT] Quick extraction failed:", error);
    return "";
  }
}
