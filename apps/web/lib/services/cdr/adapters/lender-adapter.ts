/**
 * Lender Adapter Implementation
 *
 * Implements the ILenderAdapter interface for fetching CDR product data.
 * Handles version negotiation, rate limiting, and error recovery.
 */

import type {
  ILenderAdapter,
  CDRBrandInfo,
  AdapterFetchResult,
  AdapterError,
  LenderRegistration,
} from "./base-adapter";
import { generateCDRHeaders, parseCDRError } from "./base-adapter";
import { discoverBrandByMapping } from "./cdr-register-discovery";
import { findMappingByAccreditation, type LenderCDRMapping } from "./lender-registry";
import type {
  CDRProductDetail,
  CDRProductsResponse,
  CDRProductDetailResponse,
  CDRVersionInfo,
  MappedCDRProduct,
  CDRSyncResult,
} from "../types";
import { mapCDRProductToSchema } from "../cdrService";

// Request configuration
const REQUEST_TIMEOUT_MS = 30000;
const MAX_RETRIES = 3;
const RETRY_DELAY_MS = 1000;

/**
 * Sleep helper for retry delays
 */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Lender Adapter class
 */
export class LenderAdapter implements ILenderAdapter {
  readonly lenderId: string;
  readonly lenderName: string;
  readonly accreditationNumber: string;

  private mapping: LenderCDRMapping | undefined;
  private brandInfo: CDRBrandInfo | null = null;
  private currentVersion: string = "3";

  constructor(registration: LenderRegistration) {
    this.lenderId = registration.shortName.toLowerCase();
    this.lenderName = registration.name;
    this.accreditationNumber = registration.accreditationNumber;
    this.mapping = findMappingByAccreditation(registration.accreditationNumber);
  }

  /**
   * Discover brand info from CDR Register
   */
  async discoverBrand(): Promise<CDRBrandInfo | null> {
    if (this.brandInfo) {
      return this.brandInfo;
    }

    if (!this.mapping) {
      console.warn(
        `[ADAPTER:${this.lenderId}] No CDR mapping found for accreditation: ${this.accreditationNumber}`
      );
      return null;
    }

    this.brandInfo = await discoverBrandByMapping(this.mapping);
    return this.brandInfo;
  }

  /**
   * Build the base URL for API calls
   * CDR Register returns base URI without /cds-au/v1 path, so we need to append it
   */
  private async getBaseUrl(): Promise<string | null> {
    const brandInfo = await this.discoverBrand();
    if (!brandInfo?.publicBaseUri) return null;

    let baseUrl = brandInfo.publicBaseUri;

    // Ensure we have the CDR standard path
    if (!baseUrl.includes("/cds-au/v1")) {
      // Remove trailing slash if present
      baseUrl = baseUrl.replace(/\/$/, "");
      baseUrl = `${baseUrl}/cds-au/v1`;
    }

    return baseUrl;
  }

  /**
   * Fetch with retry logic for CDR errors
   */
  private async fetchWithRetry(
    url: string,
    options: RequestInit = {}
  ): Promise<{
    data: unknown;
    versionInfo: CDRVersionInfo;
    headers: Headers;
  }> {
    let lastError: AdapterError | null = null;
    let attempt = 0;

    while (attempt < MAX_RETRIES) {
      attempt++;

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

      try {
        const headers = generateCDRHeaders(this.currentVersion);
        const response = await fetch(url, {
          ...options,
          signal: controller.signal,
          headers: {
            ...headers,
            ...options.headers,
          },
        });

        clearTimeout(timeoutId);

        // Handle version mismatch (406)
        if (response.status === 406) {
          const maxVersion = response.headers.get("x-v");
          const minVersion = response.headers.get("x-min-v");
          console.warn(
            `[ADAPTER:${this.lenderId}] Version ${this.currentVersion} rejected. Supported: v${minVersion}-v${maxVersion}`
          );

          // Retry with supported version
          if (maxVersion) {
            this.currentVersion = maxVersion;
            continue; // Retry immediately
          }
        }

        // Handle rate limiting (429)
        if (response.status === 429) {
          const retryAfter = parseInt(response.headers.get("Retry-After") || "60", 10);
          console.warn(
            `[ADAPTER:${this.lenderId}] Rate limited. Waiting ${retryAfter}s (attempt ${attempt}/${MAX_RETRIES})`
          );

          if (attempt < MAX_RETRIES) {
            await sleep(retryAfter * 1000);
            continue;
          }
        }

        // Handle service unavailable (503)
        if (response.status === 503) {
          console.warn(
            `[ADAPTER:${this.lenderId}] Service unavailable (attempt ${attempt}/${MAX_RETRIES})`
          );

          if (attempt < MAX_RETRIES) {
            await sleep(RETRY_DELAY_MS * attempt);
            continue;
          }
        }

        // Parse error for non-OK responses
        if (!response.ok) {
          lastError = parseCDRError(response.status, response.headers);
          if (!lastError.canRetry || attempt >= MAX_RETRIES) {
            throw new Error(lastError.message);
          }
          await sleep(RETRY_DELAY_MS * attempt);
          continue;
        }

        // Success
        const data = await response.json();
        const versionInfo: CDRVersionInfo = {
          requestedVersion: this.currentVersion,
          actualVersion: response.headers.get("x-v") || this.currentVersion,
          minSupported: response.headers.get("x-min-v") || null,
          maxSupported: response.headers.get("x-v") || null,
        };

        return { data, versionInfo, headers: response.headers };
      } catch (error) {
        clearTimeout(timeoutId);

        if (error instanceof Error && error.name === "AbortError") {
          console.warn(
            `[ADAPTER:${this.lenderId}] Request timeout (attempt ${attempt}/${MAX_RETRIES})`
          );
          if (attempt < MAX_RETRIES) {
            await sleep(RETRY_DELAY_MS * attempt);
            continue;
          }
        }

        throw error;
      }
    }

    throw new Error(lastError?.message || "Max retries exceeded");
  }

  /**
   * Fetch residential mortgage products
   */
  async fetchProducts(): Promise<AdapterFetchResult> {
    const errors: AdapterError[] = [];
    const products: CDRProductDetail[] = [];

    const baseUrl = await this.getBaseUrl();
    if (!baseUrl) {
      return {
        products: [],
        versionInfo: {
          requestedVersion: this.currentVersion,
          actualVersion: null,
          minSupported: null,
          maxSupported: null,
        },
        brandInfo: null,
        errors: [
          {
            code: "NOT_FOUND",
            message: `No CDR endpoint found for ${this.lenderName}`,
            statusCode: 404,
            canRetry: false,
          },
        ],
      };
    }

    // Fetch product list
    const listUrl = `${baseUrl}/banking/products?product-category=RESIDENTIAL_MORTGAGES&page-size=100`;
    console.log(`[ADAPTER:${this.lenderId}] Fetching products from: ${listUrl}`);

    try {
      const { data, versionInfo } = await this.fetchWithRetry(listUrl);
      const response = data as CDRProductsResponse;

      console.log(
        `[ADAPTER:${this.lenderId}] Found ${response.data.products.length} mortgage products`
      );

      // Fetch details for each product
      for (const product of response.data.products) {
        const detail = await this.fetchProductDetail(product.productId);
        if (detail) {
          products.push(detail);
        } else {
          // Use summary if detail fetch fails
          products.push(product as CDRProductDetail);
        }
      }

      return {
        products,
        versionInfo,
        brandInfo: this.brandInfo,
        errors,
      };
    } catch (error) {
      console.error(`[ADAPTER:${this.lenderId}] Failed to fetch products:`, error);
      errors.push({
        code: "UNKNOWN",
        message: error instanceof Error ? error.message : "Unknown error",
        statusCode: 500,
        canRetry: false,
      });

      return {
        products: [],
        versionInfo: {
          requestedVersion: this.currentVersion,
          actualVersion: null,
          minSupported: null,
          maxSupported: null,
        },
        brandInfo: this.brandInfo,
        errors,
      };
    }
  }

  /**
   * Fetch detailed product info with rates and fees
   */
  async fetchProductDetail(productId: string): Promise<CDRProductDetail | null> {
    const baseUrl = await this.getBaseUrl();
    if (!baseUrl) return null;

    const detailUrl = `${baseUrl}/banking/products/${productId}`;

    try {
      const { data } = await this.fetchWithRetry(detailUrl);
      const response = data as CDRProductDetailResponse;
      return response.data;
    } catch (error) {
      console.warn(
        `[ADAPTER:${this.lenderId}] Failed to fetch product detail ${productId}:`,
        error
      );
      return null;
    }
  }

  /**
   * Map CDR products to internal schema
   */
  mapProducts(products: CDRProductDetail[]): MappedCDRProduct[] {
    return products.map((p) =>
      mapCDRProductToSchema(p, this.lenderId, this.currentVersion)
    );
  }

  /**
   * Full sync: discover, fetch, map
   */
  async sync(): Promise<CDRSyncResult> {
    const startTime = Date.now();

    console.log(`[ADAPTER:${this.lenderId}] Starting sync for ${this.lenderName}`);

    // Discover brand
    await this.discoverBrand();

    // Fetch products
    const result = await this.fetchProducts();

    // Map products
    const mappedProducts = this.mapProducts(result.products);

    // Filter out zero-rate products
    const validProducts = mappedProducts.filter((p) => {
      const rate = parseFloat(p.interestRate || "0");
      return rate > 0;
    });

    console.log(
      `[ADAPTER:${this.lenderId}] Sync complete: ${validProducts.length} valid products from ${result.products.length} total`
    );

    return {
      bank: this.lenderId,
      success: result.errors.length === 0,
      productsFound: result.products.length,
      productsCreated: 0, // Updated by sync service
      productsUpdated: 0, // Updated by sync service
      rateChanges: [],
      versionInfo: result.versionInfo,
      duration: Date.now() - startTime,
      error: result.errors.length > 0 ? result.errors[0].message : undefined,
    };
  }
}

/**
 * Create adapter for a lender registration
 */
export function createLenderAdapter(registration: LenderRegistration): LenderAdapter {
  return new LenderAdapter(registration);
}

/**
 * Create adapters for all active lenders
 */
export function createAdaptersForActiveLenders(
  lenders: LenderRegistration[]
): LenderAdapter[] {
  return lenders.filter((l) => l.isActive).map((l) => new LenderAdapter(l));
}
