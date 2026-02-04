/**
 * BID Narrative Generator
 *
 * Generates ASIC RG 273 compliant Best Interests Duty narratives using Gemini AI.
 * Uses hybrid context from structured product data and RAG policy documents.
 */

import { generateText } from "ai";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { env } from "@/lib/env";
import {
  getLenderContextForScenario,
  formatLenderContextForPrompt,
  type LenderContext,
} from "./lender-context-service";
import { isMockAIEnabled, generateMockNarrative } from "./mock-generator";
import type { ClientScenario } from "@/lib/drizzle/schema";
import type { RequiredFeatures } from "@/lib/drizzle/schema/client_scenarios";

// Create Google AI provider instance
// Note: The AI SDK automatically manages API versions for Gemini 3 models
// and handles thinking capabilities through providerOptions.thinkingConfig
const google = createGoogleGenerativeAI({
  apiKey: env.GEMINI_API_KEY,
});

// Current prompt version for audit trail
export const PROMPT_VERSION = "1.3.0"; // Fast-paced Bid Narrator with data preprocessing

// Primary model - Gemini 3 Flash (preview, may have regional/availability issues)
const NARRATIVE_MODEL = "gemini-3-flash-preview";
// Fallback model - Gemini 2.0 Flash (more stable, wider availability)
const FALLBACK_MODEL = "gemini-2.0-flash";

// Thinking level configuration for Gemini 3 models (not used for 2.0)
// 'minimal' = fastest, minimal reasoning (Gemini 3 Flash only)
// 'low' = minimizes latency/cost, good for simple tasks
// 'medium' = balanced reasoning
// 'high' = maximum reasoning depth (default, dynamic)
type ThinkingLevel = "minimal" | "low" | "medium" | "high";
const THINKING_LEVEL: ThinkingLevel = "low"; // Low thinking for faster responses with good quality

/**
 * Performance metrics for narrative generation
 */
export interface GenerationMetrics {
  total_duration_ms: number;
  context_fetch_ms: number;
  ai_generation_ms: number;
  parsing_ms: number;
  input_tokens: number;
  output_tokens: number;
  total_tokens: number;
  lender_count: number;
  product_count: number;
  policy_chunks_count: number;
}

/**
 * Generated narrative structure
 */
export interface GeneratedNarrative {
  executive_summary: string;
  goals_objectives_markdown: string;
  comparison_matrix_markdown: string;
  best_interests_evidence: string;
  conflict_priority_disclosure: string | null;
  full_markdown: string;
  recommended_lender_id: string | null;
  recommended_product_name: string | null;
  has_commission_conflict: boolean;
  lender_snapshots: LenderSnapshot[];
  rag_sources_used: RAGSource[];
  metrics: GenerationMetrics;
  /** Model that produced the narrative (for audit trail) */
  model_used: string;
}

export interface LenderSnapshot {
  lender_id: string;
  lender_name: string;
  product_name: string;
  interest_rate: string;
  comparison_rate: string | null;
  fees_total: number;
  upfront_commission: string | null;
  trail_commission: string | null;
  snapshot_at: string;
}

export interface RAGSource {
  document_filename: string;
  policy_type: string;
  similarity: number;
}

/**
 * System prompt for fast-paced Bid Narrator (Gemini 3 Flash optimized)
 */
const SYSTEM_PROMPT = `You are a fast-paced Bid Narrator. Your goal is to summarize mortgage products clearly and quickly.

RULES:
1. DATA FILTER: Completely ignore any products with an interest_rate of "0.0000" or null. They are placeholders.
2. TOP 3 ONLY: Only narrate the top 3 best products based on the lowest interest_rate.
3. STRUCTURE: Use a "Lender > Product > Rate" format.
4. BREVITY: Do not use introductory filler (e.g., "Here is what I found..."). Start immediately with the data.
5. FEES: Mention the 'fees_total' only if they exceed $1,000.

TONE: Professional, crisp, and high-energy.

## OUTPUT FORMAT

You must respond with a JSON object containing these fields:

{
  "executive_summary": "2-3 crisp sentences with the top recommendation",
  "goals_objectives_markdown": "Brief markdown of client's key requirements",
  "comparison_matrix_markdown": "Markdown table: | Lender | Product | Rate | Fees (if >$1000) |",
  "best_interests_evidence": "Concise explanation of why top 3 were selected, why others excluded",
  "conflict_priority_disclosure": "If commission conflict exists, one sentence disclosure. Null if none.",
  "recommended_lender_id": "ID of the recommended lender",
  "recommended_product_name": "Name of the recommended product",
  "has_commission_conflict": true/false
}

## COMPLIANCE (ASIC RG 273)

While being fast, ensure:
- Priority given to client interests over broker commission
- Comparison of minimum 3 products
- Clear reasoning for recommendation`;

/**
 * Parse AI response into structured narrative
 */
function parseNarrativeResponse(
  response: string,
  context: LenderContext
): Omit<GeneratedNarrative, "metrics" | "model_used"> {
  try {
    // Extract JSON from response (handle markdown code blocks)
    let jsonStr = response;
    const jsonMatch = response.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (jsonMatch) {
      jsonStr = jsonMatch[1].trim();
    }

    const parsed = JSON.parse(jsonStr);

    // Build lender snapshots from context
    const lenderSnapshots: LenderSnapshot[] = [];
    for (const lender of context.structuredData.lenders) {
      for (const product of lender.products) {
        const feesTotal =
          parseFloat(product.application_fee || "0") +
          parseFloat(product.annual_fee || "0") +
          parseFloat(product.monthly_fee || "0") * 12 +
          parseFloat(product.discharge_fee || "0");

        lenderSnapshots.push({
          lender_id: lender.id,
          lender_name: lender.name,
          product_name: product.product_name,
          interest_rate: product.interest_rate,
          comparison_rate: product.comparison_rate,
          fees_total: feesTotal,
          upfront_commission: product.upfront_commission_percentage,
          trail_commission: product.trail_commission_percentage,
          snapshot_at: new Date().toISOString(),
        });
      }
    }

    // Build RAG sources from context
    const ragSources: RAGSource[] = context.policyContext.map((ctx) => ({
      document_filename: ctx.document_filename,
      policy_type: ctx.policy_type,
      similarity: ctx.similarity,
    }));

    // Build full markdown document
    const fullMarkdown = buildFullMarkdown(parsed);

    return {
      executive_summary: parsed.executive_summary || "",
      goals_objectives_markdown: parsed.goals_objectives_markdown || "",
      comparison_matrix_markdown: parsed.comparison_matrix_markdown || "",
      best_interests_evidence: parsed.best_interests_evidence || "",
      conflict_priority_disclosure: parsed.conflict_priority_disclosure || null,
      full_markdown: fullMarkdown,
      recommended_lender_id: parsed.recommended_lender_id || null,
      recommended_product_name: parsed.recommended_product_name || null,
      has_commission_conflict: parsed.has_commission_conflict || false,
      lender_snapshots: lenderSnapshots,
      rag_sources_used: ragSources,
    };
  } catch (error) {
    console.error("Failed to parse narrative response:", error);
    throw new Error(
      `Failed to parse AI response: ${error instanceof Error ? error.message : "Unknown error"}`
    );
  }
}

/**
 * Build full markdown document from parsed sections
 */
function buildFullMarkdown(parsed: Record<string, string | boolean | null>): string {
  const sections: string[] = [];

  sections.push("# Best Interests Duty Narrative\n");

  sections.push("## Executive Summary\n");
  sections.push(parsed.executive_summary as string || "");
  sections.push("");

  if (parsed.conflict_priority_disclosure) {
    sections.push("## ⚠️ Conflict of Interest Disclosure\n");
    sections.push(parsed.conflict_priority_disclosure as string);
    sections.push("");
  }

  sections.push("## Client Goals & Objectives\n");
  sections.push(parsed.goals_objectives_markdown as string || "");
  sections.push("");

  sections.push("## Product Comparison Matrix\n");
  sections.push(parsed.comparison_matrix_markdown as string || "");
  sections.push("");

  sections.push("## Best Interests Evidence\n");
  sections.push(parsed.best_interests_evidence as string || "");
  sections.push("");

  sections.push("---\n");
  sections.push(
    `*Generated: ${new Date().toISOString()} | Prompt Version: ${PROMPT_VERSION}*`
  );

  return sections.join("\n");
}

/**
 * Detect commission conflict
 *
 * Returns true if recommended lender has higher commission than cheaper alternatives
 */
function detectCommissionConflict(
  context: LenderContext,
  recommendedLenderId: string | null
): boolean {
  if (!recommendedLenderId) return false;

  const allProducts = context.structuredData.lenders.flatMap((l) => l.products);

  const recommendedProducts = allProducts.filter(
    (p) => p.lender_id === recommendedLenderId
  );
  const otherProducts = allProducts.filter(
    (p) => p.lender_id !== recommendedLenderId
  );

  if (recommendedProducts.length === 0 || otherProducts.length === 0) {
    return false;
  }

  // Get recommended product's commission
  const recommendedCommission =
    parseFloat(recommendedProducts[0].upfront_commission_percentage || "0") +
    parseFloat(recommendedProducts[0].trail_commission_percentage || "0");

  // Check if any cheaper alternative has lower commission
  const recommendedRate = parseFloat(recommendedProducts[0].interest_rate);

  for (const product of otherProducts) {
    const rate = parseFloat(product.interest_rate);
    const commission =
      parseFloat(product.upfront_commission_percentage || "0") +
      parseFloat(product.trail_commission_percentage || "0");

    // Cheaper rate but lower commission = conflict
    if (rate < recommendedRate && commission < recommendedCommission) {
      return true;
    }
  }

  return false;
}

/**
 * Format Gemini API errors into user-friendly messages
 */
function formatGeminiErrorMessage(error: unknown): string | null {
  const msg = error instanceof Error ? error.message : String(error);
  if (msg.includes("API key") || msg.includes("401") || msg.includes("UNAUTHENTICATED")) {
    return "Invalid or missing Gemini API key. Check GEMINI_API_KEY in your environment.";
  }
  if (msg.includes("404") || msg.includes("NOT_FOUND") || msg.includes("model")) {
    return "AI model not available. The service may be temporarily unavailable.";
  }
  if (msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED") || msg.includes("quota")) {
    return "API rate limit exceeded. Please try again in a few minutes.";
  }
  if (msg.includes("500") || msg.includes("INTERNAL")) {
    return "Google AI service error. Please try again shortly.";
  }
  return null;
}

/**
 * Generate BID narrative for a scenario
 */
export async function generateBIDNarrative(
  scenario: ClientScenario
): Promise<GeneratedNarrative> {
  const startTime = performance.now();
  console.log(`[BID-GEN] Starting narrative generation for scenario ${scenario.id}`);

  // Track context fetch time
  const contextStartTime = performance.now();
  const context = await getLenderContextForScenario(scenario);
  const contextFetchMs = performance.now() - contextStartTime;

  // Use mock generator if enabled (for testing without API quota)
  if (isMockAIEnabled()) {
    console.log("[BID-GEN] Using MOCK AI generator (USE_MOCK_AI=true)");
    return generateMockNarrative(scenario, context);
  }

  if (context.structuredData.lenders.length === 0) {
    throw new Error("No lenders found for comparison");
  }

  const totalProducts = context.structuredData.lenders.reduce(
    (sum, l) => sum + l.products.length,
    0
  );
  if (totalProducts === 0) {
    throw new Error("No eligible products found for this scenario");
  }

  // Format context for AI prompt
  const contextPrompt = formatLenderContextForPrompt(context);

  // Track AI generation time
  const aiStartTime = performance.now();
  const promptText = `Generate a Best Interests Duty narrative for the following client scenario and lender comparison data.

${contextPrompt}

Important:
- Compare ALL provided lenders
- Recommend the product that is genuinely in the client's best interests
- If you recommend a product with higher commission than cheaper alternatives, you MUST disclose and justify this
- Your response must be valid JSON matching the specified format`;

  let result: Awaited<ReturnType<typeof generateText>>;
  let modelUsed = NARRATIVE_MODEL;

  const tryGenerate = async (model: string, options: Parameters<typeof generateText>[0]) => {
    console.log(`[BID-GEN] Calling ${model} (context: ${contextPrompt.length} chars)`);
    return generateText(options);
  };

  try {
    result = await tryGenerate(NARRATIVE_MODEL, {
      model: google(NARRATIVE_MODEL),
      system: SYSTEM_PROMPT,
      prompt: promptText,
      maxOutputTokens: 4096,
      providerOptions: {
        google: {
          thinkingConfig: {
            thinkingLevel: THINKING_LEVEL,
          } as { thinkingLevel: string },
        },
      },
    });
  } catch (primaryError) {
    const errMsg =
      primaryError instanceof Error ? primaryError.message : String(primaryError);
    console.warn(`[BID-GEN] ${NARRATIVE_MODEL} failed (${errMsg}), retrying with ${FALLBACK_MODEL}`);

    try {
      result = await tryGenerate(FALLBACK_MODEL, {
        model: google(FALLBACK_MODEL),
        system: SYSTEM_PROMPT,
        prompt: promptText,
        temperature: 0.3,
        maxOutputTokens: 4096,
      });
      modelUsed = FALLBACK_MODEL;
    } catch (fallbackError) {
      const fallbackMsg =
        fallbackError instanceof Error ? fallbackError.message : String(fallbackError);
      console.error("[BID-GEN] Both models failed:", { primary: errMsg, fallback: fallbackMsg });

      const userMessage = formatGeminiErrorMessage(primaryError) ?? formatGeminiErrorMessage(fallbackError);
      throw new Error(userMessage ?? `AI generation failed: ${errMsg}`);
    }
  }

  const aiGenerationMs = performance.now() - aiStartTime;
  if (modelUsed !== NARRATIVE_MODEL) {
    console.log(`[BID-GEN] Used fallback model ${modelUsed}`);
  }

  // Track parsing time
  const parseStartTime = performance.now();
  console.log(`[BID-GEN] AI complete, parsing response (${result.text.length} chars)`);

  // Parse response
  const parsedNarrative = parseNarrativeResponse(result.text, context);
  const parsingMs = performance.now() - parseStartTime;

  // Double-check commission conflict detection
  const hasConflict = detectCommissionConflict(
    context,
    parsedNarrative.recommended_lender_id
  );

  let hasCommissionConflict = parsedNarrative.has_commission_conflict;
  let conflictDisclosure = parsedNarrative.conflict_priority_disclosure;

  if (hasConflict && !hasCommissionConflict) {
    console.warn(
      "[BID-GEN] Commission conflict detected but AI did not flag it - overriding"
    );
    hasCommissionConflict = true;
    if (!conflictDisclosure) {
      conflictDisclosure =
        "Note: The recommended product may have higher broker commission than some alternatives. " +
        "This recommendation is based on the product's suitability for the client's specific needs and circumstances.";
    }
  }

  const totalDurationMs = performance.now() - startTime;

  // Build metrics
  const metrics: GenerationMetrics = {
    total_duration_ms: Math.round(totalDurationMs),
    context_fetch_ms: Math.round(contextFetchMs),
    ai_generation_ms: Math.round(aiGenerationMs),
    parsing_ms: Math.round(parsingMs),
    input_tokens: result.usage?.inputTokens ?? 0,
    output_tokens: result.usage?.outputTokens ?? 0,
    total_tokens: result.usage?.totalTokens ?? 0,
    lender_count: context.structuredData.lenders.length,
    product_count: totalProducts,
    policy_chunks_count: context.policyContext.length,
  };

  // Build complete narrative with metrics
  const narrative: GeneratedNarrative = {
    ...parsedNarrative,
    has_commission_conflict: hasCommissionConflict,
    conflict_priority_disclosure: conflictDisclosure,
    metrics,
    model_used: modelUsed,
  };

  console.log(`[BID-GEN] Narrative generated successfully:`, {
    scenarioId: scenario.id,
    recommendedLender: narrative.recommended_lender_id,
    hasConflict: narrative.has_commission_conflict,
    metrics: {
      totalMs: metrics.total_duration_ms,
      contextMs: metrics.context_fetch_ms,
      aiMs: metrics.ai_generation_ms,
      tokens: metrics.total_tokens,
    },
  });

  return narrative;
}
