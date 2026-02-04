/**
 * Base Lender Adapter
 *
 * Abstract interface for CDR API adapters.
 * Each lender can have specific quirks handled by their adapter.
 */

import type {
  CDRProductDetail,
  CDRVersionInfo,
  MappedCDRProduct,
  CDRSyncResult,
} from "../types";

/**
 * Lender registration info from CSV
 */
export interface LenderRegistration {
  name: string;
  shortName: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  accreditationNumber: string;
  isActive: boolean;
}

/**
 * CDR brand discovery result
 */
export interface CDRBrandInfo {
  brandId: string;
  brandName: string;
  legalEntityId: string;
  legalEntityName: string;
  publicBaseUri: string;
  status: "ACTIVE" | "INACTIVE" | "REMOVED";
  lastUpdated: string;
}

/**
 * Adapter fetch result
 */
export interface AdapterFetchResult {
  products: CDRProductDetail[];
  versionInfo: CDRVersionInfo;
  brandInfo: CDRBrandInfo | null;
  errors: AdapterError[];
}

/**
 * Adapter error with retry info
 */
export interface AdapterError {
  code: "VERSION_MISMATCH" | "RATE_LIMITED" | "SERVICE_UNAVAILABLE" | "NOT_FOUND" | "UNKNOWN";
  message: string;
  statusCode: number;
  retryAfter?: number; // seconds
  canRetry: boolean;
}

/**
 * CDR mandatory headers
 */
export interface CDRHeaders {
  "x-v": string;
  "x-min-v"?: string;
  "x-fapi-interaction-id": string;
  Accept: string;
}

/**
 * Generate a UUID v4 (compatible with older Node.js)
 */
function generateUUID(): string {
  // Use crypto.randomUUID if available, otherwise fallback
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }

  // Fallback UUID generation
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Generate CDR compliant headers
 */
export function generateCDRHeaders(version: string = "3"): CDRHeaders {
  return {
    "x-v": version,
    "x-fapi-interaction-id": generateUUID(),
    Accept: "application/json",
  };
}

/**
 * Parse CDR error response
 */
export function parseCDRError(
  statusCode: number,
  headers: Headers,
  body?: unknown
): AdapterError {
  switch (statusCode) {
    case 406:
      return {
        code: "VERSION_MISMATCH",
        message: `API version ${headers.get("x-v") || "unknown"} not supported. Min: ${headers.get("x-min-v") || "?"}, Max: ${headers.get("x-v") || "?"}`,
        statusCode,
        canRetry: true,
      };

    case 429:
      const retryAfter = parseInt(headers.get("Retry-After") || "60", 10);
      return {
        code: "RATE_LIMITED",
        message: `Rate limited. Retry after ${retryAfter} seconds.`,
        statusCode,
        retryAfter,
        canRetry: true,
      };

    case 503:
      return {
        code: "SERVICE_UNAVAILABLE",
        message: "CDR service temporarily unavailable",
        statusCode,
        retryAfter: 30,
        canRetry: true,
      };

    case 404:
      return {
        code: "NOT_FOUND",
        message: "Resource not found",
        statusCode,
        canRetry: false,
      };

    default:
      return {
        code: "UNKNOWN",
        message: `CDR API error: ${statusCode}`,
        statusCode,
        canRetry: statusCode >= 500,
      };
  }
}

/**
 * Abstract base adapter interface
 */
export interface ILenderAdapter {
  readonly lenderId: string;
  readonly lenderName: string;
  readonly accreditationNumber: string;

  /**
   * Discover brand info from CDR Register
   */
  discoverBrand(): Promise<CDRBrandInfo | null>;

  /**
   * Fetch residential mortgage products
   */
  fetchProducts(): Promise<AdapterFetchResult>;

  /**
   * Fetch detailed product info with rates and fees
   */
  fetchProductDetail(productId: string): Promise<CDRProductDetail | null>;

  /**
   * Map CDR products to internal schema
   */
  mapProducts(products: CDRProductDetail[]): MappedCDRProduct[];

  /**
   * Full sync: discover, fetch, map
   */
  sync(): Promise<CDRSyncResult>;
}
