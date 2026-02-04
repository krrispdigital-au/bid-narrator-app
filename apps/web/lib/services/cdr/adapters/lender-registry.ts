/**
 * Lender Registry
 *
 * Maps internal accreditation numbers to CDR brand identifiers.
 * Provides lookup between our CSV registry and CDR Register data.
 */

import type { LenderRegistration, CDRBrandInfo } from "./base-adapter";

/**
 * CDR Brand mapping for known Australian lenders
 * Maps our accreditation numbers to CDR Register brand names for discovery
 */
export interface LenderCDRMapping {
  accreditationNumber: string;
  internalId: string;
  cdrBrandNames: string[]; // Multiple possible names to match
  cdrLegalEntityNames: string[];
  knownBaseUri?: string; // Fallback if discovery fails
  abn?: string;
}

/**
 * Known lender mappings (based on CDR Register data)
 * These map our internal IDs to CDR Register identifiers
 */
export const LENDER_CDR_MAPPINGS: LenderCDRMapping[] = [
  {
    accreditationNumber: "ACC001",
    internalId: "cba",
    cdrBrandNames: ["Commonwealth Bank", "CommBank", "CBA"],
    cdrLegalEntityNames: ["Commonwealth Bank of Australia"],
    knownBaseUri: "https://api.commbank.com.au/public/cds-au/v1",
    abn: "48123123124",
  },
  {
    accreditationNumber: "ACC002",
    internalId: "westpac",
    cdrBrandNames: ["Westpac", "Westpac Banking Corporation"],
    cdrLegalEntityNames: ["Westpac Banking Corporation"],
    knownBaseUri: "https://digital-api.westpac.com.au/cds-au/v1",
    abn: "33007457141",
  },
  {
    accreditationNumber: "ACC003",
    internalId: "anz",
    cdrBrandNames: ["ANZ", "ANZ Bank", "Australia and New Zealand Banking Group"],
    cdrLegalEntityNames: ["Australia and New Zealand Banking Group Limited"],
    knownBaseUri: "https://api.anz/cds-au/v1",
    abn: "11005357522",
  },
  {
    accreditationNumber: "ACC004",
    internalId: "nab",
    cdrBrandNames: ["NAB", "National Australia Bank"],
    cdrLegalEntityNames: ["National Australia Bank Limited"],
    knownBaseUri: "https://openbank.api.nab.com.au/cds-au/v1",
    abn: "12004044937",
  },
  {
    accreditationNumber: "ACC005",
    internalId: "macquarie",
    cdrBrandNames: ["Macquarie", "Macquarie Bank"],
    cdrLegalEntityNames: ["Macquarie Bank Limited"],
    knownBaseUri: "https://api.macquarie.com.au/cds-au/v1",
    abn: "46008583542",
  },
  {
    accreditationNumber: "ACC006",
    internalId: "ing",
    cdrBrandNames: ["ING", "ING Australia", "ING Direct"],
    cdrLegalEntityNames: ["ING Bank (Australia) Limited"],
    knownBaseUri: "https://openbanking.api.ing.com.au/cds-au/v1",
    abn: "24000893292",
  },
  {
    accreditationNumber: "ACC007",
    internalId: "suncorp",
    cdrBrandNames: ["Suncorp", "Suncorp Bank"],
    cdrLegalEntityNames: ["Suncorp-Metway Limited"],
    knownBaseUri: "https://id-ob.suncorpbank.com.au/cds-au/v1",
    abn: "66010831722",
  },
  {
    accreditationNumber: "ACC008",
    internalId: "boq",
    cdrBrandNames: ["BOQ", "Bank of Queensland"],
    cdrLegalEntityNames: ["Bank of Queensland Limited"],
    knownBaseUri: "https://secure.bankofqueensland.com.au/cds-au/v1",
    abn: "32009656740",
  },
];

/**
 * Find CDR mapping by accreditation number
 */
export function findMappingByAccreditation(
  accreditationNumber: string
): LenderCDRMapping | undefined {
  return LENDER_CDR_MAPPINGS.find(
    (m) => m.accreditationNumber === accreditationNumber
  );
}

/**
 * Find CDR mapping by internal ID
 */
export function findMappingByInternalId(
  internalId: string
): LenderCDRMapping | undefined {
  return LENDER_CDR_MAPPINGS.find(
    (m) => m.internalId.toLowerCase() === internalId.toLowerCase()
  );
}

/**
 * Match a CDR brand to our internal mapping
 */
export function matchBrandToMapping(
  brandName: string,
  legalEntityName?: string
): LenderCDRMapping | undefined {
  const normalizedBrand = brandName.toLowerCase().trim();
  const normalizedEntity = legalEntityName?.toLowerCase().trim();

  for (const mapping of LENDER_CDR_MAPPINGS) {
    // Check brand names
    for (const name of mapping.cdrBrandNames) {
      if (normalizedBrand.includes(name.toLowerCase()) ||
          name.toLowerCase().includes(normalizedBrand)) {
        return mapping;
      }
    }

    // Check legal entity names
    if (normalizedEntity) {
      for (const name of mapping.cdrLegalEntityNames) {
        if (normalizedEntity.includes(name.toLowerCase()) ||
            name.toLowerCase().includes(normalizedEntity)) {
          return mapping;
        }
      }
    }
  }

  return undefined;
}

/**
 * Parse lenders from CSV content
 */
export function parseLendersCSV(csvContent: string): LenderRegistration[] {
  const lines = csvContent.trim().split("\n");
  const headers = lines[0].split(",").map((h) => h.trim());

  const lenders: LenderRegistration[] = [];

  for (let i = 1; i < lines.length; i++) {
    const values = lines[i].split(",").map((v) => v.trim());
    if (values.length < headers.length) continue;

    const record: Record<string, string> = {};
    headers.forEach((header, idx) => {
      record[header] = values[idx];
    });

    lenders.push({
      name: record["Lender Name"] || "",
      shortName: record["Short Name"] || "",
      contactName: record["Contact Name"] || "",
      contactEmail: record["Contact Email"] || "",
      contactPhone: record["Contact Phone"] || "",
      accreditationNumber: record["Accreditation Number"] || "",
      isActive: record["Active"]?.toLowerCase() === "true",
    });
  }

  return lenders;
}

/**
 * Get all active lenders with their CDR mappings
 */
export function getActiveLendersWithMappings(
  lenders: LenderRegistration[]
): Array<LenderRegistration & { cdrMapping: LenderCDRMapping | undefined }> {
  return lenders
    .filter((l) => l.isActive)
    .map((lender) => ({
      ...lender,
      cdrMapping: findMappingByAccreditation(lender.accreditationNumber),
    }));
}

/**
 * Get all configured bank IDs
 */
export function getAllConfiguredBankIds(): string[] {
  return LENDER_CDR_MAPPINGS.map((m) => m.internalId);
}
