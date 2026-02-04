/**
 * Test CDR Lender Adapter
 *
 * Verifies the real-time CDR integration by fetching products from a lender.
 * Run with: npx tsx scripts/test-cdr-adapter.ts [lenderId]
 *
 * Examples:
 *   npx tsx scripts/test-cdr-adapter.ts cba
 *   npx tsx scripts/test-cdr-adapter.ts nab
 */

import {
  LenderAdapter,
  parseLendersCSV,
  getActiveLendersWithMappings,
  fetchCDRRegisterBrands,
  discoverBrandByInternalId,
} from "../lib/services/cdr/adapters";
import type { LenderRegistration } from "../lib/services/cdr/adapters";
import * as fs from "fs";
import * as path from "path";

// Default to CBA if no lender specified
const targetLenderId = process.argv[2]?.toLowerCase() || "cba";

async function testDiscovery() {
  console.log("═══════════════════════════════════════════════════════════════");
  console.log("           CDR Lender Adapter Integration Test");
  console.log("═══════════════════════════════════════════════════════════════\n");

  // Step 1: Load and parse CSV
  console.log("📁 STEP 1: Loading lenders-template.csv\n");

  const csvPath = path.join(process.cwd(), "public/templates/lenders-template.csv");
  let lenders: LenderRegistration[] = [];

  try {
    const csvContent = fs.readFileSync(csvPath, "utf-8");
    lenders = parseLendersCSV(csvContent);
    console.log(`   ✓ Loaded ${lenders.length} lenders from CSV`);
    console.log(
      `   ✓ Active lenders: ${lenders.filter((l) => l.isActive).length}`
    );
  } catch (error) {
    console.error("   ✗ Failed to load CSV:", error);
    process.exit(1);
  }

  // Step 2: CDR Register Discovery
  console.log("\n📡 STEP 2: Fetching CDR Register brands\n");

  try {
    const brands = await fetchCDRRegisterBrands();
    console.log(`   ✓ Found ${brands.length} banking brands in CDR Register`);

    // Show first 5 brands
    console.log("\n   Sample brands:");
    brands.slice(0, 5).forEach((b) => {
      console.log(`   - ${b.brandName}: ${b.publicBaseUri}`);
    });
  } catch (error) {
    console.error("   ✗ Failed to fetch CDR Register:", error);
    // Continue with fallback URLs
  }

  // Step 3: Discover target lender
  console.log(`\n🔍 STEP 3: Discovering ${targetLenderId.toUpperCase()} brand\n`);

  const brandInfo = await discoverBrandByInternalId(targetLenderId);

  if (brandInfo) {
    console.log("   ✓ Brand discovered:");
    console.log(`     - Brand ID: ${brandInfo.brandId}`);
    console.log(`     - Brand Name: ${brandInfo.brandName}`);
    console.log(`     - Base URI: ${brandInfo.publicBaseUri}`);
    console.log(`     - Status: ${brandInfo.status}`);
  } else {
    console.error(`   ✗ No brand found for ${targetLenderId}`);
    process.exit(1);
  }

  // Step 4: Create adapter and fetch products
  console.log(`\n🏦 STEP 4: Creating adapter for ${targetLenderId.toUpperCase()}\n`);

  const activeLenders = getActiveLendersWithMappings(lenders);
  const targetLender = activeLenders.find(
    (l) => l.cdrMapping?.internalId === targetLenderId
  );

  if (!targetLender) {
    console.error(`   ✗ Lender ${targetLenderId} not found in CSV or not active`);
    process.exit(1);
  }

  const adapter = new LenderAdapter(targetLender);
  console.log(`   ✓ Adapter created for: ${adapter.lenderName}`);
  console.log(`   ✓ Accreditation: ${adapter.accreditationNumber}`);

  // Step 5: Fetch products
  console.log("\n📊 STEP 5: Fetching residential mortgage products\n");

  const startTime = Date.now();
  const result = await adapter.fetchProducts();
  const duration = Date.now() - startTime;

  console.log(`   Duration: ${duration}ms`);
  console.log(`   Products found: ${result.products.length}`);
  console.log(`   API Version: ${result.versionInfo.actualVersion || "unknown"}`);

  if (result.errors.length > 0) {
    console.log("\n   ⚠️  Errors encountered:");
    result.errors.forEach((e) => {
      console.log(`   - [${e.code}] ${e.message}`);
    });
  }

  // Step 6: Map and display products
  if (result.products.length > 0) {
    console.log("\n📋 STEP 6: Mapping products to internal schema\n");

    const mappedProducts = adapter.mapProducts(result.products);

    // Filter valid products (non-zero rates)
    const validProducts = mappedProducts.filter((p) => {
      const rate = parseFloat(p.interestRate || "0");
      return rate > 0;
    });

    console.log(`   Total products: ${mappedProducts.length}`);
    console.log(`   Valid products (rate > 0): ${validProducts.length}`);

    // Display top 5 products by rate
    console.log("\n   Top 5 Products by Interest Rate:");
    console.log("   ─────────────────────────────────────────────────────────");

    validProducts
      .sort((a, b) => parseFloat(a.interestRate) - parseFloat(b.interestRate))
      .slice(0, 5)
      .forEach((p, i) => {
        const rate = (parseFloat(p.interestRate) * 100).toFixed(2);
        const comparison = p.comparisonRate
          ? (parseFloat(p.comparisonRate) * 100).toFixed(2)
          : "N/A";
        console.log(`   ${i + 1}. ${p.productName}`);
        console.log(`      Rate: ${rate}% | Comparison: ${comparison}%`);
        console.log(`      Type: ${p.rateType} | Purpose: ${p.loanPurpose}`);
        console.log(
          `      Features: ${
            Object.entries(p.features)
              .filter(([_, v]) => v)
              .map(([k]) => k.replace(/_/g, " "))
              .join(", ") || "None"
          }`
        );
        console.log("");
      });

    // Summary
    console.log("═══════════════════════════════════════════════════════════════");
    console.log("                         SUMMARY");
    console.log("═══════════════════════════════════════════════════════════════");
    console.log(`   Lender: ${adapter.lenderName}`);
    console.log(`   Products Fetched: ${result.products.length}`);
    console.log(`   Valid Products: ${validProducts.length}`);
    console.log(`   Duration: ${duration}ms`);
    console.log(`   Status: ${result.errors.length === 0 ? "✓ SUCCESS" : "⚠ PARTIAL"}`);
    console.log("═══════════════════════════════════════════════════════════════\n");
  } else {
    console.log("\n   ⚠️  No products returned. Check error messages above.\n");
  }

  process.exit(result.errors.length === 0 ? 0 : 1);
}

// Run test
testDiscovery().catch((error) => {
  console.error("\n❌ Test failed with error:", error);
  process.exit(1);
});
