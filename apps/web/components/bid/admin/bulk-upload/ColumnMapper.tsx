"use client";

import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";

export interface ColumnMapping {
  name: string | null;
  short_name: string | null;
  bdm_contact_name: string | null;
  bdm_contact_email: string | null;
  bdm_contact_phone: string | null;
  accreditation_number: string | null;
  is_active: string | null;
}

interface ColumnMapperProps {
  csvHeaders: string[];
  mapping: ColumnMapping;
  onMappingChange: (mapping: ColumnMapping) => void;
}

const LENDER_FIELDS: {
  key: keyof ColumnMapping;
  label: string;
  required: boolean;
  description: string;
}[] = [
  {
    key: "name",
    label: "Lender Name",
    required: true,
    description: "Full lender name",
  },
  {
    key: "short_name",
    label: "Short Name",
    required: true,
    description: "Max 10 characters",
  },
  {
    key: "bdm_contact_name",
    label: "Contact Name",
    required: false,
    description: "BDM contact name",
  },
  {
    key: "bdm_contact_email",
    label: "Contact Email",
    required: false,
    description: "BDM email address",
  },
  {
    key: "bdm_contact_phone",
    label: "Contact Phone",
    required: false,
    description: "BDM phone number",
  },
  {
    key: "accreditation_number",
    label: "Accreditation #",
    required: false,
    description: "Accreditation number",
  },
  {
    key: "is_active",
    label: "Active Status",
    required: false,
    description: "true/false or yes/no",
  },
];

const SKIP_VALUE = "__skip__";

export function ColumnMapper({
  csvHeaders,
  mapping,
  onMappingChange,
}: ColumnMapperProps) {
  const handleChange = (field: keyof ColumnMapping, value: string) => {
    onMappingChange({
      ...mapping,
      [field]: value === SKIP_VALUE ? null : value,
    });
  };

  return (
    <div className="space-y-4">
      <div className="rounded-lg bg-muted/50 p-4">
        <p className="text-sm text-muted-foreground">
          Map your file columns to the lender fields. Required fields are marked
          with an asterisk (*).
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {LENDER_FIELDS.map((field) => (
          <div key={field.key} className="space-y-2">
            <Label className="flex items-center gap-2">
              {field.label}
              {field.required && <span className="text-destructive">*</span>}
              {mapping[field.key] && (
                <Badge variant="secondary" className="text-xs">
                  Mapped
                </Badge>
              )}
            </Label>
            <Select
              value={mapping[field.key] || SKIP_VALUE}
              onValueChange={(value) => handleChange(field.key, value)}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select column..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={SKIP_VALUE}>
                  <span className="text-muted-foreground">-- Skip --</span>
                </SelectItem>
                {csvHeaders.map((header) => (
                  <SelectItem key={header} value={header}>
                    {header}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">{field.description}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Auto-detect column mappings based on common header names
 */
export function autoDetectMapping(headers: string[]): ColumnMapping {
  const mapping: ColumnMapping = {
    name: null,
    short_name: null,
    bdm_contact_name: null,
    bdm_contact_email: null,
    bdm_contact_phone: null,
    accreditation_number: null,
    is_active: null,
  };

  const headerLower = headers.map((h) => h.toLowerCase().trim());

  // Name detection
  const namePatterns = ["lender name", "lender_name", "name", "bank name", "bank", "lender"];
  for (const pattern of namePatterns) {
    const idx = headerLower.findIndex((h) => h === pattern || h.includes(pattern));
    if (idx !== -1 && !mapping.name) {
      mapping.name = headers[idx];
      break;
    }
  }

  // Short name detection
  const shortNamePatterns = ["short name", "short_name", "shortname", "abbreviation", "code", "abbrev"];
  for (const pattern of shortNamePatterns) {
    const idx = headerLower.findIndex((h) => h === pattern || h.includes(pattern));
    if (idx !== -1 && !mapping.short_name) {
      mapping.short_name = headers[idx];
      break;
    }
  }

  // Contact name detection
  const contactNamePatterns = ["contact name", "contact_name", "bdm name", "bdm_name", "bdm contact"];
  for (const pattern of contactNamePatterns) {
    const idx = headerLower.findIndex((h) => h === pattern || h.includes(pattern));
    if (idx !== -1 && !mapping.bdm_contact_name) {
      mapping.bdm_contact_name = headers[idx];
      break;
    }
  }

  // Email detection
  const emailPatterns = ["email", "contact email", "bdm email", "e-mail"];
  for (const pattern of emailPatterns) {
    const idx = headerLower.findIndex((h) => h === pattern || h.includes(pattern));
    if (idx !== -1 && !mapping.bdm_contact_email) {
      mapping.bdm_contact_email = headers[idx];
      break;
    }
  }

  // Phone detection
  const phonePatterns = ["phone", "contact phone", "bdm phone", "telephone", "mobile"];
  for (const pattern of phonePatterns) {
    const idx = headerLower.findIndex((h) => h === pattern || h.includes(pattern));
    if (idx !== -1 && !mapping.bdm_contact_phone) {
      mapping.bdm_contact_phone = headers[idx];
      break;
    }
  }

  // Accreditation detection
  const accredPatterns = ["accreditation", "accred", "license", "licence"];
  for (const pattern of accredPatterns) {
    const idx = headerLower.findIndex((h) => h === pattern || h.includes(pattern));
    if (idx !== -1 && !mapping.accreditation_number) {
      mapping.accreditation_number = headers[idx];
      break;
    }
  }

  // Active status detection
  const activePatterns = ["active", "status", "is_active", "enabled"];
  for (const pattern of activePatterns) {
    const idx = headerLower.findIndex((h) => h === pattern || h.includes(pattern));
    if (idx !== -1 && !mapping.is_active) {
      mapping.is_active = headers[idx];
      break;
    }
  }

  return mapping;
}
