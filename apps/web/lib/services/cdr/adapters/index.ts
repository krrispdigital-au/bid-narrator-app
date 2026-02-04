/**
 * CDR Lender Adapters
 *
 * Provides abstraction layer for CDR API integration with multiple lenders.
 */

// Base adapter types and utilities
export {
  type LenderRegistration,
  type CDRBrandInfo,
  type AdapterFetchResult,
  type AdapterError,
  type CDRHeaders,
  type ILenderAdapter,
  generateCDRHeaders,
  parseCDRError,
} from "./base-adapter";

// Lender registry and mappings
export {
  LENDER_CDR_MAPPINGS,
  type LenderCDRMapping,
  findMappingByAccreditation,
  findMappingByInternalId,
  matchBrandToMapping,
  parseLendersCSV,
  getActiveLendersWithMappings,
  getAllConfiguredBankIds,
} from "./lender-registry";

// CDR Register discovery
export {
  fetchCDRRegisterBrands,
  discoverBrandByInternalId,
  discoverBrandByMapping,
  discoverAllBankingBrands,
  getPublicBaseUri,
  clearBrandCache,
  searchBrandsByName,
} from "./cdr-register-discovery";

// Lender adapter implementation
export {
  LenderAdapter,
  createLenderAdapter,
  createAdaptersForActiveLenders,
} from "./lender-adapter";
