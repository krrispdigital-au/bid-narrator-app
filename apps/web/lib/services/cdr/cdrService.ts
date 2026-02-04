/**
 * CDR (Consumer Data Right) Service
 * Implements API version negotiation and residential mortgage data fetching
 * Compliant with Australian CDR Banking API Specifications
 */

import {
  CDR_BANKS,
  CDR_ERROR_CODES,
  type CDRBankConfig,
  type CDRVersionInfo,
  type CDRProductsResponse,
  type CDRProductDetailResponse,
  type CDRProductDetail,
  type CDRLendingRate,
  type CDRFee,
  type MappedCDRProduct,
  type CDRSyncResult,
} from "./types";

// Default API version (CDR standard)
const DEFAULT_VERSION = "3";

// Request timeout in milliseconds
const REQUEST_TIMEOUT = 30000;

/**
 * CDR API Error with version info
 */
export class CDRApiError extends Error {
  constructor(
    message: string,
    public statusCode: number,
    public errorCode: string | null,
    public versionInfo: CDRVersionInfo
  ) {
    super(message);
    this.name = "CDRApiError";
  }
}

/**
 * Fetch with CDR version negotiation
 * Handles 406 Not Acceptable errors by retrying with supported version
 */
export async function fetchWithVersioning(
  url: string,
  options: RequestInit = {}
): Promise<{
  data: unknown;
  versionInfo: CDRVersionInfo;
  responseHeaders: Record<string, string>;
}> {
  const versionInfo: CDRVersionInfo = {
    requestedVersion: DEFAULT_VERSION,
    actualVersion: null,
    minSupported: null,
    maxSupported: null,
  };

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT);

  try {
    // First attempt with default version
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        "x-v": DEFAULT_VERSION,
        Accept: "application/json",
        "Content-Type": "application/json",
        ...options.headers,
      },
    });

    // Capture response headers
    const responseHeaders: Record<string, string> = {};
    response.headers.forEach((value, key) => {
      responseHeaders[key] = value;
    });

    // Check for version negotiation error (406 Not Acceptable)
    if (response.status === 406) {
      const maxSupported = response.headers.get("x-v");
      const minSupported = response.headers.get("x-min-v");

      versionInfo.minSupported = minSupported;
      versionInfo.maxSupported = maxSupported;

      console.warn(
        `[CDR] Version ${DEFAULT_VERSION} rejected. Bank supports v${minSupported} to v${maxSupported}`
      );

      // Always retry with max supported version on 406 (version incompatibility)
      const retryVersion = maxSupported || minSupported || "1";
      versionInfo.requestedVersion = retryVersion;

      console.log(`[CDR] Retrying with version ${retryVersion}`);

      const retryResponse = await fetch(url, {
        ...options,
        signal: controller.signal,
        headers: {
          "x-v": retryVersion,
          Accept: "application/json",
          "Content-Type": "application/json",
          ...options.headers,
        },
      });

      // Update response headers from retry
      retryResponse.headers.forEach((value, key) => {
        responseHeaders[key] = value;
      });

      if (!retryResponse.ok) {
        throw new CDRApiError(
          `CDR API retry failed: ${retryResponse.status}`,
          retryResponse.status,
          null,
          versionInfo
        );
      }

      versionInfo.actualVersion = retryVersion;
      const data = await retryResponse.json();
      return { data, versionInfo, responseHeaders };
    }

    if (!response.ok) {
      throw new CDRApiError(
        `CDR API error: ${response.status} ${response.statusText}`,
        response.status,
        null,
        versionInfo
      );
    }

    versionInfo.actualVersion = response.headers.get("x-v") || DEFAULT_VERSION;
    const data = await response.json();
    return { data, versionInfo, responseHeaders };
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Fetch residential mortgage products from a bank
 */
export async function fetchResidentialMortgages(
  bankId: string
): Promise<{
  products: CDRProductDetail[];
  versionInfo: CDRVersionInfo;
  responseHeaders: Record<string, string>;
}> {
  const bank = CDR_BANKS[bankId];
  if (!bank) {
    throw new Error(`Unknown bank: ${bankId}`);
  }

  const url = `${bank.baseUrl}${bank.productsEndpoint}?product-category=RESIDENTIAL_MORTGAGES&page-size=100`;

  console.log(`[CDR] Fetching mortgages from ${bank.name}: ${url}`);

  const { data, versionInfo, responseHeaders } = await fetchWithVersioning(url);
  const response = data as CDRProductsResponse;

  const products: CDRProductDetail[] = [];

  // Fetch details for each product
  for (const product of response.data.products) {
    try {
      const detailUrl = `${bank.baseUrl}${bank.productDetailsEndpoint.replace("{productId}", product.productId)}`;
      const { data: detailData } = await fetchWithVersioning(detailUrl, {
        headers: {
          "x-v": versionInfo.actualVersion || DEFAULT_VERSION,
        },
      });
      const detailResponse = detailData as CDRProductDetailResponse;
      products.push(detailResponse.data);
    } catch (error) {
      console.warn(
        `[CDR] Failed to fetch details for product ${product.productId}:`,
        error
      );
      // Continue with basic product info if details fail
      products.push(product as CDRProductDetail);
    }
  }

  return { products, versionInfo, responseHeaders };
}

/**
 * Map CDR lending rate type to our rate type enum
 */
function mapRateType(
  lendingRates: CDRLendingRate[] | undefined
): "variable" | "fixed_1yr" | "fixed_2yr" | "fixed_3yr" | "fixed_5yr" {
  if (!lendingRates || lendingRates.length === 0) {
    return "variable";
  }

  const primaryRate = lendingRates[0];

  switch (primaryRate.lendingRateType) {
    case "FIXED":
      // Check additional value for term
      const termValue = primaryRate.additionalValue?.toLowerCase() || "";
      if (termValue.includes("1") || termValue.includes("12")) return "fixed_1yr";
      if (termValue.includes("2") || termValue.includes("24")) return "fixed_2yr";
      if (termValue.includes("3") || termValue.includes("36")) return "fixed_3yr";
      if (termValue.includes("5") || termValue.includes("60")) return "fixed_5yr";
      return "fixed_1yr"; // Default fixed
    case "VARIABLE":
    case "FLOATING":
    case "MARKET_LINKED":
      return "variable";
    default:
      return "variable";
  }
}

/**
 * Map CDR repayment type to our enum
 */
function mapRepaymentType(
  lendingRates: CDRLendingRate[] | undefined
): "pi" | "io" | "both" {
  if (!lendingRates || lendingRates.length === 0) {
    return "pi";
  }

  const hasPI = lendingRates.some(
    (r) => r.repaymentType === "PRINCIPAL_AND_INTEREST"
  );
  const hasIO = lendingRates.some((r) => r.repaymentType === "INTEREST_ONLY");

  if (hasPI && hasIO) return "both";
  if (hasIO) return "io";
  return "pi";
}

/**
 * Map CDR loan purpose to our enum
 */
function mapLoanPurpose(
  lendingRates: CDRLendingRate[] | undefined
): "owner_occupied" | "investment" | "both" {
  if (!lendingRates || lendingRates.length === 0) {
    return "both";
  }

  const hasOwnerOccupied = lendingRates.some(
    (r) => r.loanPurpose === "OWNER_OCCUPIED"
  );
  const hasInvestment = lendingRates.some((r) => r.loanPurpose === "INVESTMENT");

  if (hasOwnerOccupied && hasInvestment) return "both";
  if (hasInvestment) return "investment";
  return "owner_occupied";
}

/**
 * Extract fee amount by type
 */
function extractFee(
  fees: CDRFee[] | undefined,
  feeType: string,
  fallbackName?: string
): string {
  if (!fees) return "0";

  const fee = fees.find(
    (f) =>
      f.feeType === feeType ||
      (fallbackName && f.name.toLowerCase().includes(fallbackName.toLowerCase()))
  );

  return fee?.amount || "0";
}

/**
 * Map CDR features to our feature flags
 */
function mapFeatures(
  features: Array<{ featureType: string }> | undefined
): MappedCDRProduct["features"] {
  const result = {
    offset_account: false,
    redraw_facility: false,
    split_loan: false,
    portable: false,
    extra_repayments: false,
    repayment_holiday: false,
  };

  if (!features) return result;

  for (const feature of features) {
    const type = feature.featureType.toUpperCase();

    if (type.includes("OFFSET")) {
      result.offset_account = true;
    }
    if (type.includes("REDRAW")) {
      result.redraw_facility = true;
    }
    if (type.includes("SPLIT") || type.includes("LOAN_SPLITTING")) {
      result.split_loan = true;
    }
    if (type.includes("PORTAB")) {
      result.portable = true;
    }
    if (
      type.includes("EXTRA") ||
      type.includes("ADDITIONAL_PAYMENTS") ||
      type.includes("UNLIMITED_REPAYMENTS")
    ) {
      result.extra_repayments = true;
    }
    if (type.includes("HOLIDAY") || type.includes("REPAYMENT_PAUSE")) {
      result.repayment_holiday = true;
    }
  }

  return result;
}

/**
 * Extract comparison rate (REQUIRED by ASIC RG 234)
 * Returns the comparison rate from lending rates
 */
function extractComparisonRate(
  lendingRates: CDRLendingRate[] | undefined
): string | null {
  if (!lendingRates || lendingRates.length === 0) {
    return null;
  }

  // Find a rate that has comparison rate
  for (const rate of lendingRates) {
    if (rate.comparisonRate) {
      return rate.comparisonRate;
    }
  }

  return null;
}

/**
 * Extract primary interest rate
 */
function extractInterestRate(
  lendingRates: CDRLendingRate[] | undefined
): string {
  if (!lendingRates || lendingRates.length === 0) {
    return "0";
  }

  // Find the primary variable or fixed rate
  const primaryRate =
    lendingRates.find(
      (r) =>
        r.lendingRateType === "VARIABLE" ||
        r.lendingRateType === "FIXED" ||
        r.lendingRateType === "FLOATING"
    ) || lendingRates[0];

  return primaryRate.rate || "0";
}

/**
 * Extract loan amount constraints
 */
function extractLoanConstraints(
  constraints: Array<{
    constraintType: string;
    additionalValue?: string;
  }> | undefined
): { min: number | null; max: number | null } {
  const result = { min: null as number | null, max: null as number | null };

  if (!constraints) return result;

  for (const constraint of constraints) {
    if (constraint.constraintType === "MIN_LIMIT" && constraint.additionalValue) {
      result.min = parseInt(constraint.additionalValue, 10) || null;
    }
    if (constraint.constraintType === "MAX_LIMIT" && constraint.additionalValue) {
      result.max = parseInt(constraint.additionalValue, 10) || null;
    }
  }

  return result;
}

/**
 * Map CDR product to our schema
 */
export function mapCDRProductToSchema(
  product: CDRProductDetail,
  bankId: string,
  apiVersion: string
): MappedCDRProduct {
  const loanConstraints = extractLoanConstraints(product.constraints);

  return {
    externalProductId: product.productId,
    bank: bankId,
    productName: product.name,
    description: product.description,
    interestRate: extractInterestRate(product.lendingRates),
    comparisonRate: extractComparisonRate(product.lendingRates), // RG 234 REQUIRED
    applicationFee: extractFee(product.fees, "UPFRONT", "application"),
    annualFee: extractFee(product.fees, "PERIODIC", "annual"),
    monthlyFee: extractFee(product.fees, "PERIODIC", "monthly"),
    dischargeFee: extractFee(product.fees, "EXIT", "discharge"),
    minLoanAmount: loanConstraints.min,
    maxLoanAmount: loanConstraints.max,
    maxLvr: null, // CDR doesn't always provide this
    repaymentType: mapRepaymentType(product.lendingRates),
    loanPurpose: mapLoanPurpose(product.lendingRates),
    rateType: mapRateType(product.lendingRates),
    features: mapFeatures(product.features),
    lastUpdated: new Date(product.lastUpdated),
    cdrDataSource: {
      bank: bankId,
      productId: product.productId,
      fetchedAt: new Date().toISOString(),
      apiVersion,
    },
  };
}

/**
 * Fetch and map all residential mortgages from a bank
 */
export async function fetchAndMapBankProducts(
  bankId: string
): Promise<CDRSyncResult> {
  const startTime = Date.now();

  try {
    const { products, versionInfo, responseHeaders } =
      await fetchResidentialMortgages(bankId);

    const mappedProducts = products.map((p) =>
      mapCDRProductToSchema(p, bankId, versionInfo.actualVersion || DEFAULT_VERSION)
    );

    return {
      bank: bankId,
      success: true,
      productsFound: products.length,
      productsCreated: 0, // Will be updated by sync action
      productsUpdated: 0, // Will be updated by sync action
      rateChanges: [],
      versionInfo,
      duration: Date.now() - startTime,
    };
  } catch (error) {
    const versionInfo: CDRVersionInfo = {
      requestedVersion: DEFAULT_VERSION,
      actualVersion: null,
      minSupported: null,
      maxSupported: null,
    };

    if (error instanceof CDRApiError) {
      return {
        bank: bankId,
        success: false,
        productsFound: 0,
        productsCreated: 0,
        productsUpdated: 0,
        rateChanges: [],
        versionInfo: error.versionInfo,
        duration: Date.now() - startTime,
        error: error.message,
      };
    }

    return {
      bank: bankId,
      success: false,
      productsFound: 0,
      productsCreated: 0,
      productsUpdated: 0,
      rateChanges: [],
      versionInfo,
      duration: Date.now() - startTime,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
}

/**
 * Get all supported bank IDs
 */
export function getSupportedBanks(): string[] {
  return Object.keys(CDR_BANKS);
}

/**
 * Get bank configuration
 */
export function getBankConfig(bankId: string): CDRBankConfig | undefined {
  return CDR_BANKS[bankId];
}

/**
 * Fetch all products for a bank (any category)
 * Used by policy sync to get product URLs
 */
export async function fetchBankProducts(
  bankId: string
): Promise<Array<{ productId: string; name: string; description: string }>> {
  const bank = CDR_BANKS[bankId];
  if (!bank) {
    throw new Error(`Unknown bank: ${bankId}`);
  }

  // Fetch all residential mortgages (the main category for this app)
  const url = `${bank.baseUrl}${bank.productsEndpoint}?product-category=RESIDENTIAL_MORTGAGES&page-size=100`;

  console.log(`[CDR] Fetching products from ${bank.name}: ${url}`);

  const { data } = await fetchWithVersioning(url);
  const response = data as CDRProductsResponse;

  return response.data.products.map((p) => ({
    productId: p.productId,
    name: p.name,
    description: p.description,
  }));
}

/**
 * Fetch detailed product information including policy URLs
 */
export async function fetchProductDetails(
  bankId: string,
  productId: string
): Promise<CDRProductDetail | null> {
  const bank = CDR_BANKS[bankId];
  if (!bank) {
    throw new Error(`Unknown bank: ${bankId}`);
  }

  const url = `${bank.baseUrl}${bank.productDetailsEndpoint.replace("{productId}", productId)}`;

  try {
    const { data } = await fetchWithVersioning(url);
    const response = data as CDRProductDetailResponse;
    return response.data;
  } catch (error) {
    console.error(`[CDR] Failed to fetch product details for ${productId}:`, error);
    return null;
  }
}
