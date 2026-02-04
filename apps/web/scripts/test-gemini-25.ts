/**
 * Test script for Gemini 3 Flash with Low Thinking Mode
 * Run with: USE_MOCK_AI=false npx dotenv -e .env.local -- npx tsx scripts/test-gemini-25.ts
 */

import { db } from "../lib/drizzle/db";
import { clientScenarios, bidNarratives } from "../lib/drizzle/schema";
import { eq, desc } from "drizzle-orm";
import { generateBIDNarrative, PROMPT_VERSION } from "../lib/bid/narrative-generator";

async function testGenerate() {
  console.log("🚀 Testing Gemini 3 Flash with Low Thinking Mode");
  console.log("Prompt Version:", PROMPT_VERSION);
  console.log("");

  // Get the most recent scenario
  const [scenario] = await db
    .select()
    .from(clientScenarios)
    .orderBy(desc(clientScenarios.created_at))
    .limit(1);

  if (!scenario) {
    console.error("❌ No scenarios found in database");
    process.exit(1);
  }

  console.log("📋 Scenario:", scenario.client_reference);
  console.log("   ID:", scenario.id);
  console.log("   Lenders:", scenario.selected_lender_ids.length);
  console.log("");

  // Delete existing narrative if any
  await db.delete(bidNarratives).where(eq(bidNarratives.scenario_id, scenario.id));

  // Update status
  await db
    .update(clientScenarios)
    .set({ status: "generating" })
    .where(eq(clientScenarios.id, scenario.id));

  console.log("⏳ Generating narrative with Gemini 3 Flash...");
  const startTime = Date.now();

  try {
    const narrative = await generateBIDNarrative(scenario);
    const duration = ((Date.now() - startTime) / 1000).toFixed(2);

    console.log("");
    console.log("✅ Success! Duration:", duration, "seconds");
    console.log("");
    console.log("📊 Metrics:");
    console.log("   - Context fetch:", narrative.metrics.context_fetch_ms, "ms");
    console.log("   - AI Generation:", narrative.metrics.ai_generation_ms, "ms");
    console.log("   - Parsing:", narrative.metrics.parsing_ms, "ms");
    console.log("   - Input tokens:", narrative.metrics.input_tokens);
    console.log("   - Output tokens:", narrative.metrics.output_tokens);
    console.log("   - Total tokens:", narrative.metrics.total_tokens);
    console.log("");
    console.log("🏦 Recommended Lender:", narrative.recommended_lender_id);
    console.log("📦 Recommended Product:", narrative.recommended_product_name);
    console.log("⚠️  Commission Conflict:", narrative.has_commission_conflict);
    console.log("");
    console.log("--- EXECUTIVE SUMMARY ---");
    console.log(narrative.executive_summary);

    // Update status
    await db
      .update(clientScenarios)
      .set({ status: "narrative_generated" })
      .where(eq(clientScenarios.id, scenario.id));
  } catch (error) {
    console.error("❌ Error:", error instanceof Error ? error.message : error);
    await db
      .update(clientScenarios)
      .set({ status: "error" })
      .where(eq(clientScenarios.id, scenario.id));
  }

  process.exit(0);
}

testGenerate();
