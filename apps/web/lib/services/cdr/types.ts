/**
 * CDR (Consumer Data Right) Type Definitions
 * Based on Australian CDR Banking API Specifications
 */

// CDR API Version negotiation
export interface CDRVersionInfo {
  requestedVersion: string;
  actualVersion: string | null;
  minSupported: string | null;
  maxSupported: string | null;
}

// CDR Error codes
export const CDR_ERROR_CODES = {
  MISSING_VERSION: "urn:au-cds:error:cds-all:Header/MissingVersion",
  INVALID_VERSION: "urn:au-cds:error:cds-all:Header/InvalidVersion",
  UNSUPPORTED_VERSION: "urn:au-cds:error:cds-all:Header/UnsupportedVersion",
} as const;

// Bank configuration
export interface CDRBankConfig {
  id: string;
  name: string;
  shortName: string;
  baseUrl: string;
  productsEndpoint: string;
  productDetailsEndpoint: string;
}

// CDR Bank configurations (public CDR endpoints)
// Note: These are public/unauthenticated endpoints per CDR standards
export const CDR_BANKS: Record<string, CDRBankConfig> = {
  cba: {
    id: "cba",
    name: "Commonwealth Bank of Australia",
    shortName: "CBA",
    baseUrl: "https://api.commbank.com.au/public/cds-au/v1",
    productsEndpoint: "/banking/products",
    productDetailsEndpoint: "/banking/products/{productId}",
  },
  nab: {
    id: "nab",
    name: "National Australia Bank",
    shortName: "NAB",
    baseUrl: "https://openbank.api.nab.com.au/cds-au/v1",
    productsEndpoint: "/banking/products",
    productDetailsEndpoint: "/banking/products/{productId}",
  },
  westpac: {
    id: "westpac",
    name: "Westpac Banking Corporation",
    shortName: "Westpac",
    baseUrl: "https://digital-api.westpac.com.au/cds-au/v1",
    productsEndpoint: "/banking/products",
    productDetailsEndpoint: "/banking/products/{productId}",
  },
  anz: {
    id: "anz",
    name: "Australia and New Zealand Banking Group",
    shortName: "ANZ",
    baseUrl: "https://api.anz/cds-au/v1",
    productsEndpoint: "/banking/products",
    productDetailsEndpoint: "/banking/products/{productId}",
  },
  macquarie: {
    id: "macquarie",
    name: "Macquarie Bank",
    shortName: "Macquarie",
    baseUrl: "https://api.macquarie.com.au/cds-au/v1",
    productsEndpoint: "/banking/products",
    productDetailsEndpoint: "/banking/products/{productId}",
  },
};

// CDR Product Category (we're interested in RESIDENTIAL_MORTGAGES)
export type CDRProductCategory =
  | "BUSINESS_LOANS"
  | "CRED_AND_CHRG_CARDS"
  | "LEASES"
  | "MARGIN_LOANS"
  | "OVERDRAFTS"
  | "PERS_LOANS"
  | "REGULATED_TRUST_ACCOUNTS"
  | "RESIDENTIAL_MORTGAGES"
  | "TERM_DEPOSITS"
  | "TRADE_FINANCE"
  | "TRANS_AND_SAVINGS_ACCOUNTS"
  | "TRAVEL_CARDS";

// CDR Lending Rate Type
export type CDRLendingRateType =
  | "BUNDLE_DISCOUNT_FIXED"
  | "BUNDLE_DISCOUNT_VARIABLE"
  | "CASH_ADVANCE"
  | "DISCOUNT"
  | "FIXED"
  | "FLOATING"
  | "INTRODUCTORY"
  | "MARKET_LINKED"
  | "PENALTY"
  | "PURCHASE"
  | "VARIABLE";

// CDR Fee Type
export type CDRFeeType =
  | "DEPOSIT"
  | "EVENT"
  | "EXIT"
  | "PAYMENT"
  | "PERIODIC"
  | "PURCHASE"
  | "TRANSACTION"
  | "UPFRONT"
  | "VARIABLE"
  | "WITHDRAWAL";

// CDR Lending Rate
export interface CDRLendingRate {
  lendingRateType: CDRLendingRateType;
  rate: string; // Decimal string
  comparisonRate?: string;
  calculationFrequency?: string;
  applicationFrequency?: string;
  interestPaymentDue?: string;
  repaymentType?: "INTEREST_ONLY" | "PRINCIPAL_AND_INTEREST";
  loanPurpose?: "INVESTMENT" | "OWNER_OCCUPIED";
  tiers?: Array<{
    name: string;
    unitOfMeasure: string;
    minimumValue: number;
    maximumValue?: number;
    rateApplicationMethod?: string;
    applicabilityConditions?: {
      additionalInfo?: string;
      additionalInfoUri?: string;
    };
  }>;
  additionalValue?: string;
  additionalInfo?: string;
  additionalInfoUri?: string;
}

// CDR Fee
export interface CDRFee {
  name: string;
  feeType: CDRFeeType;
  amount?: string;
  balanceRate?: string;
  transactionRate?: string;
  accruedRate?: string;
  accrualFrequency?: string;
  currency?: string;
  additionalValue?: string;
  additionalInfo?: string;
  additionalInfoUri?: string;
  discounts?: Array<{
    description: string;
    discountType: string;
    amount?: string;
    balanceRate?: string;
    transactionRate?: string;
    accruedRate?: string;
    feeRate?: string;
    additionalValue?: string;
    additionalInfo?: string;
    additionalInfoUri?: string;
    eligibility?: Array<{
      discountEligibilityType: string;
      additionalValue?: string;
      additionalInfo?: string;
      additionalInfoUri?: string;
    }>;
  }>;
}

// CDR Feature
export interface CDRFeature {
  featureType: string;
  additionalValue?: string;
  additionalInfo?: string;
  additionalInfoUri?: string;
}

// CDR Product (from list endpoint)
export interface CDRProductSummary {
  productId: string;
  effectiveFrom?: string;
  effectiveTo?: string;
  lastUpdated: string;
  productCategory: CDRProductCategory;
  name: string;
  description: string;
  brand: string;
  brandName?: string;
  applicationUri?: string;
  isTailored: boolean;
  additionalInformation?: {
    overviewUri?: string;
    termsUri?: string;
    eligibilityUri?: string;
    feesAndPricingUri?: string;
    bundleUri?: string;
  };
}

// CDR Product Detail (from product details endpoint)
export interface CDRProductDetail extends CDRProductSummary {
  bundles?: Array<{
    name: string;
    description: string;
    additionalInfo?: string;
    additionalInfoUri?: string;
    productIds?: string[];
  }>;
  features?: CDRFeature[];
  constraints?: Array<{
    constraintType: string;
    additionalValue?: string;
    additionalInfo?: string;
    additionalInfoUri?: string;
  }>;
  eligibility?: Array<{
    eligibilityType: string;
    additionalValue?: string;
    additionalInfo?: string;
    additionalInfoUri?: string;
  }>;
  fees?: CDRFee[];
  depositRates?: Array<{
    depositRateType: string;
    rate: string;
    calculationFrequency?: string;
    applicationFrequency?: string;
    tiers?: Array<{
      name: string;
      unitOfMeasure: string;
      minimumValue: number;
      maximumValue?: number;
      rateApplicationMethod?: string;
    }>;
    additionalValue?: string;
    additionalInfo?: string;
    additionalInfoUri?: string;
  }>;
  lendingRates?: CDRLendingRate[];
}

// CDR API Response wrapper
export interface CDRProductsResponse {
  data: {
    products: CDRProductSummary[];
  };
  links: {
    self: string;
    first?: string;
    prev?: string;
    next?: string;
    last?: string;
  };
  meta: {
    totalRecords: number;
    totalPages: number;
  };
}

export interface CDRProductDetailResponse {
  data: CDRProductDetail;
  links: {
    self: string;
  };
  meta?: Record<string, unknown>;
}

// Mapped product for our schema
export interface MappedCDRProduct {
  externalProductId: string;
  bank: string;
  productName: string;
  description: string;
  interestRate: string;
  comparisonRate: string | null;
  applicationFee: string;
  annualFee: string;
  monthlyFee: string;
  dischargeFee: string;
  minLoanAmount: number | null;
  maxLoanAmount: number | null;
  maxLvr: string | null;
  repaymentType: "pi" | "io" | "both";
  loanPurpose: "owner_occupied" | "investment" | "both";
  rateType: "variable" | "fixed_1yr" | "fixed_2yr" | "fixed_3yr" | "fixed_5yr";
  features: {
    offset_account: boolean;
    redraw_facility: boolean;
    split_loan: boolean;
    portable: boolean;
    extra_repayments: boolean;
    repayment_holiday: boolean;
  };
  lastUpdated: Date;
  cdrDataSource: {
    bank: string;
    productId: string;
    fetchedAt: string;
    apiVersion: string;
  };
}

// Sync result
export interface CDRSyncResult {
  bank: string;
  success: boolean;
  productsFound: number;
  productsCreated: number;
  productsUpdated: number;
  rateChanges: Array<{
    productName: string;
    field: string;
    oldValue: string | null;
    newValue: string;
    changePercentage: number | null;
  }>;
  versionInfo: CDRVersionInfo;
  duration: number;
  error?: string;
}
