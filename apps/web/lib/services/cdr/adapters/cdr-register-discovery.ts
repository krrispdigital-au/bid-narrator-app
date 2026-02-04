/**
 * CDR Register Discovery Service
 *
 * Discovers Data Holder (bank) endpoints from the official CDR Register.
 * API: https://api.cdr.gov.au/cdr-register/v1/all/data-holders/brands/summary
 */

import type { CDRBrandInfo } from "./base-adapter";
import {
  matchBrandToMapping,
  findMappingByInternalId,
  type LenderCDRMapping,
} from "./lender-registry";

// CDR Register API endpoints
const CDR_REGISTER_BASE = "https://api.cdr.gov.au/cdr-register/v1";
const BRANDS_SUMMARY_ENDPOINT = "/all/data-holders/brands/summary";

// Cache duration (1 hour)
const CACHE_DURATION_MS = 60 * 60 * 1000;

/**
 * CDR Register Brand Summary (from API)
 */
interface CDRRegisterBrand {
  dataHolderBrandId: string;
  brandName: string;
  publicBaseUri: string;
  logoUri?: string;
  industries: string[];
  lastUpdated: string;
  abn?: string;
  acn?: string;
  arbn?: string;
}

/**
 * CDR Register API Response
 */
interface CDRRegisterResponse {
  data: CDRRegisterBrand[];
  links: {
    self: string;
  };
  meta: {
    totalRecords: number;
    totalPages: number;
  };
}

/**
 * Cached brand data
 */
interface BrandCache {
  brands: CDRRegisterBrand[];
  fetchedAt: number;
}

// In-memory cache
let brandCache: BrandCache | null = null;

/**
 * Fetch all data holder brands from CDR Register
 */
export async function fetchCDRRegisterBrands(): Promise<CDRRegisterBrand[]> {
  // Check cache
  if (brandCache && Date.now() - brandCache.fetchedAt < CACHE_DURATION_MS) {
    console.log("[CDR-REGISTER] Using cached brand data");
    return brandCache.brands;
  }

  const url = `${CDR_REGISTER_BASE}${BRANDS_SUMMARY_ENDPOINT}`;
  console.log(`[CDR-REGISTER] Fetching brands from: ${url}`);

  try {
    const response = await fetch(url, {
      headers: {
        Accept: "application/json",
        "x-v": "1",
      },
    });

    if (!response.ok) {
      throw new Error(`CDR Register API error: ${response.status} ${response.statusText}`);
    }

    const data = (await response.json()) as CDRRegisterResponse;
    console.log(`[CDR-REGISTER] Found ${data.data.length} brands`);

    // Filter for banking industry only
    const bankingBrands = data.data.filter((brand) =>
      brand.industries.includes("banking")
    );
    console.log(`[CDR-REGISTER] ${bankingBrands.length} banking brands`);

    // Update cache
    brandCache = {
      brands: bankingBrands,
      fetchedAt: Date.now(),
    };

    return bankingBrands;
  } catch (error) {
    console.error("[CDR-REGISTER] Failed to fetch brands:", error);
    // Return cached data if available, even if stale
    if (brandCache) {
      console.warn("[CDR-REGISTER] Using stale cache due to fetch error");
      return brandCache.brands;
    }
    throw error;
  }
}

/**
 * Discover brand info for a lender by internal ID
 */
export async function discoverBrandByInternalId(
  internalId: string
): Promise<CDRBrandInfo | null> {
  const mapping = findMappingByInternalId(internalId);
  if (!mapping) {
    console.warn(`[CDR-REGISTER] No mapping found for internal ID: ${internalId}`);
    return null;
  }

  return discoverBrandByMapping(mapping);
}

/**
 * Discover brand info using our internal mapping
 */
export async function discoverBrandByMapping(
  mapping: LenderCDRMapping
): Promise<CDRBrandInfo | null> {
  try {
    const brands = await fetchCDRRegisterBrands();

    // Try to find matching brand
    for (const brand of brands) {
      // Check if brand name matches any of our known names
      const matchedMapping = matchBrandToMapping(brand.brandName);
      if (matchedMapping?.internalId === mapping.internalId) {
        console.log(
          `[CDR-REGISTER] Found brand match: ${brand.brandName} -> ${mapping.internalId}`
        );
        return {
          brandId: brand.dataHolderBrandId,
          brandName: brand.brandName,
          legalEntityId: brand.dataHolderBrandId, // Using brand ID as entity ID
          legalEntityName: brand.brandName,
          publicBaseUri: brand.publicBaseUri,
          status: "ACTIVE",
          lastUpdated: brand.lastUpdated,
        };
      }
    }

    // Fallback to known URI if discovery fails
    if (mapping.knownBaseUri) {
      console.warn(
        `[CDR-REGISTER] Using fallback URI for ${mapping.internalId}: ${mapping.knownBaseUri}`
      );
      return {
        brandId: mapping.internalId,
        brandName: mapping.cdrBrandNames[0],
        legalEntityId: mapping.internalId,
        legalEntityName: mapping.cdrLegalEntityNames[0],
        publicBaseUri: mapping.knownBaseUri,
        status: "ACTIVE",
        lastUpdated: new Date().toISOString(),
      };
    }

    console.warn(`[CDR-REGISTER] No brand found for: ${mapping.internalId}`);
    return null;
  } catch (error) {
    console.error(`[CDR-REGISTER] Discovery failed for ${mapping.internalId}:`, error);

    // Use fallback on error
    if (mapping.knownBaseUri) {
      return {
        brandId: mapping.internalId,
        brandName: mapping.cdrBrandNames[0],
        legalEntityId: mapping.internalId,
        legalEntityName: mapping.cdrLegalEntityNames[0],
        publicBaseUri: mapping.knownBaseUri,
        status: "ACTIVE",
        lastUpdated: new Date().toISOString(),
      };
    }

    return null;
  }
}

/**
 * Discover all banking brands and match to our registry
 */
export async function discoverAllBankingBrands(): Promise<
  Array<{
    brand: CDRRegisterBrand;
    mapping: LenderCDRMapping | undefined;
    isConfigured: boolean;
  }>
> {
  const brands = await fetchCDRRegisterBrands();

  return brands.map((brand) => {
    const mapping = matchBrandToMapping(brand.brandName);
    return {
      brand,
      mapping,
      isConfigured: !!mapping,
    };
  });
}

/**
 * Get public base URI for a lender
 */
export async function getPublicBaseUri(internalId: string): Promise<string | null> {
  const brandInfo = await discoverBrandByInternalId(internalId);
  return brandInfo?.publicBaseUri || null;
}

/**
 * Clear the brand cache (for testing or forced refresh)
 */
export function clearBrandCache(): void {
  brandCache = null;
  console.log("[CDR-REGISTER] Brand cache cleared");
}

/**
 * Search brands by name (fuzzy match)
 */
export async function searchBrandsByName(
  searchTerm: string
): Promise<CDRRegisterBrand[]> {
  const brands = await fetchCDRRegisterBrands();
  const normalizedSearch = searchTerm.toLowerCase();

  return brands.filter(
    (brand) =>
      brand.brandName.toLowerCase().includes(normalizedSearch) ||
      normalizedSearch.includes(brand.brandName.toLowerCase())
  );
}
