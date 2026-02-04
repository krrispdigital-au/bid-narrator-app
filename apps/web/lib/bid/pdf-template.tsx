/**
 * BID Narrative PDF Template
 *
 * Professional PDF template for RG 273 compliant Best Interests Duty narratives.
 * Uses @react-pdf/renderer for server-side PDF generation.
 */

import React from "react";
import {
  Document,
  Page,
  Text,
  View,
  StyleSheet,
} from "@react-pdf/renderer";
import type {
  BidNarrative,
  LenderSnapshot,
  RAGSourceUsed,
  GenerationMetrics,
} from "@/lib/drizzle/schema/bid_narratives";
import { format } from "date-fns";

// PDF Styles
const styles = StyleSheet.create({
  page: {
    flexDirection: "column",
    backgroundColor: "#ffffff",
    padding: 40,
    fontSize: 10,
    fontFamily: "Helvetica",
  },
  header: {
    marginBottom: 20,
    borderBottomWidth: 2,
    borderBottomColor: "#1a365d",
    paddingBottom: 15,
  },
  title: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#1a365d",
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 12,
    color: "#4a5568",
  },
  conflictWarning: {
    backgroundColor: "#fef3c7",
    borderWidth: 1,
    borderColor: "#f59e0b",
    borderRadius: 4,
    padding: 12,
    marginBottom: 20,
  },
  conflictWarningTitle: {
    fontSize: 11,
    fontWeight: "bold",
    color: "#92400e",
    marginBottom: 4,
  },
  conflictWarningText: {
    fontSize: 9,
    color: "#78350f",
    lineHeight: 1.4,
  },
  section: {
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: "bold",
    color: "#1a365d",
    marginBottom: 8,
    paddingBottom: 4,
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  paragraph: {
    fontSize: 10,
    lineHeight: 1.5,
    color: "#2d3748",
    marginBottom: 8,
    textAlign: "justify",
  },
  table: {
    marginTop: 8,
    marginBottom: 8,
  },
  tableHeader: {
    flexDirection: "row",
    backgroundColor: "#f7fafc",
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  tableHeaderCell: {
    flex: 1,
    minWidth: 0,
    padding: 6,
    fontSize: 8,
    fontWeight: "bold",
    color: "#4a5568",
  },
  tableRow: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: "#edf2f7",
  },
  tableCell: {
    flex: 1,
    minWidth: 0,
    padding: 6,
    fontSize: 8,
    color: "#2d3748",
  },
  metadataSection: {
    marginTop: 30,
    paddingTop: 16,
    borderTopWidth: 2,
    borderTopColor: "#e2e8f0",
  },
  metadataTitle: {
    fontSize: 12,
    fontWeight: "bold",
    color: "#718096",
    marginBottom: 12,
  },
  metadataGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginBottom: 12,
  },
  metadataItem: {
    width: "25%",
    marginBottom: 8,
  },
  metadataLabel: {
    fontSize: 8,
    color: "#a0aec0",
    marginBottom: 2,
  },
  metadataValue: {
    fontSize: 9,
    color: "#4a5568",
  },
  footer: {
    position: "absolute",
    bottom: 30,
    left: 40,
    right: 40,
    flexDirection: "row",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: "#e2e8f0",
    paddingTop: 10,
  },
  footerText: {
    fontSize: 8,
    color: "#a0aec0",
  },
  pageNumber: {
    fontSize: 8,
    color: "#a0aec0",
  },
  listItem: {
    flexDirection: "row",
    marginBottom: 4,
    paddingLeft: 8,
  },
  bullet: {
    width: 10,
    fontSize: 10,
    color: "#4a5568",
  },
  listText: {
    flex: 1,
    fontSize: 10,
    lineHeight: 1.4,
    color: "#2d3748",
  },
  complianceNotice: {
    backgroundColor: "#f0fff4",
    borderWidth: 1,
    borderColor: "#68d391",
    borderRadius: 4,
    padding: 12,
    marginTop: 20,
  },
  complianceNoticeTitle: {
    fontSize: 10,
    fontWeight: "bold",
    color: "#22543d",
    marginBottom: 4,
  },
  complianceNoticeText: {
    fontSize: 8,
    color: "#276749",
    lineHeight: 1.4,
  },
});

interface BIDNarrativePDFProps {
  narrative: BidNarrative;
  clientReference: string;
}

/**
 * Parse markdown content into renderable sections
 * Handles headings, paragraphs, lists, and tables
 */
function parseMarkdownToComponents(markdown: string): React.ReactNode[] {
  const lines = markdown.split("\n");
  const components: React.ReactNode[] = [];
  let currentTable: string[][] = [];
  let inTable = false;
  let tableHeaders: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();

    // Skip empty lines
    if (!line) {
      if (inTable && currentTable.length > 0) {
        // Render accumulated table
        components.push(
          <View key={`table-${i}`} style={styles.table}>
            <View style={styles.tableHeader}>
              {tableHeaders.map((header, idx) => (
                <Text key={`th-${idx}`} style={styles.tableHeaderCell}>
                  {header}
                </Text>
              ))}
            </View>
            {currentTable.map((row, rowIdx) => (
              <View key={`tr-${rowIdx}`} style={styles.tableRow}>
                {row.map((cell, cellIdx) => (
                  <Text key={`td-${cellIdx}`} style={styles.tableCell}>
                    {cell}
                  </Text>
                ))}
              </View>
            ))}
          </View>
        );
        currentTable = [];
        tableHeaders = [];
        inTable = false;
      }
      continue;
    }

    // Skip main title and section titles (handled separately)
    if (line.startsWith("# ")) {
      continue;
    }

    // Handle section headers (##)
    if (line.startsWith("## ")) {
      const title = line.replace(/^##\s*/, "").replace(/[⚠️]/g, "").trim();
      components.push(
        <Text key={`h2-${i}`} style={styles.sectionTitle}>
          {title}
        </Text>
      );
      continue;
    }

    // Handle sub-headers (###)
    if (line.startsWith("### ")) {
      const title = line.replace(/^###\s*/, "");
      components.push(
        <Text
          key={`h3-${i}`}
          style={{
            ...styles.sectionTitle,
            fontSize: 11,
            marginTop: 8,
          }}
        >
          {title}
        </Text>
      );
      continue;
    }

    // Handle table rows
    if (line.startsWith("|") && line.endsWith("|")) {
      const cells = line
        .split("|")
        .map((c) => c.trim())
        .slice(1, -1); // Remove empty strings from leading/trailing |

      // Check if this is a separator row (|---|---|)
      if (cells.every((c) => /^[-:]+$/.test(c))) {
        continue;
      }

      if (!inTable) {
        // First row is headers
        tableHeaders = cells;
        inTable = true;
      } else {
        // Normalize row to match header column count for consistent layout
        const normalized = [...cells];
        while (normalized.length < tableHeaders.length) {
          normalized.push("");
        }
        currentTable.push(normalized.slice(0, tableHeaders.length));
      }
      continue;
    }

    // Handle list items
    if (line.startsWith("- ") || line.startsWith("* ")) {
      const text = line.replace(/^[-*]\s*/, "");
      components.push(
        <View key={`li-${i}`} style={styles.listItem}>
          <Text style={styles.bullet}>•</Text>
          <Text style={styles.listText}>{cleanMarkdownText(text)}</Text>
        </View>
      );
      continue;
    }

    // Handle numbered lists
    if (/^\d+\.\s/.test(line)) {
      const match = line.match(/^(\d+)\.\s(.*)$/);
      if (match) {
        components.push(
          <View key={`ol-${i}`} style={styles.listItem}>
            <Text style={styles.bullet}>{match[1]}.</Text>
            <Text style={styles.listText}>{cleanMarkdownText(match[2])}</Text>
          </View>
        );
        continue;
      }
    }

    // Handle horizontal rules
    if (line === "---" || line === "***" || line === "___") {
      continue;
    }

    // Handle italics footer line
    if (line.startsWith("*") && line.endsWith("*")) {
      continue; // Skip, we add our own footer
    }

    // Regular paragraph
    components.push(
      <Text key={`p-${i}`} style={styles.paragraph}>
        {cleanMarkdownText(line)}
      </Text>
    );
  }

  // Handle any remaining table
  if (inTable && currentTable.length > 0) {
    components.push(
      <View key="table-final" style={styles.table}>
        <View style={styles.tableHeader}>
          {tableHeaders.map((header, idx) => (
            <Text key={`th-${idx}`} style={styles.tableHeaderCell}>
              {header}
            </Text>
          ))}
        </View>
        {currentTable.map((row, rowIdx) => (
          <View key={`tr-${rowIdx}`} style={styles.tableRow}>
            {row.map((cell, cellIdx) => (
              <Text key={`td-${cellIdx}`} style={styles.tableCell}>
                {cell}
              </Text>
            ))}
          </View>
        ))}
      </View>
    );
  }

  return components;
}

/**
 * Clean markdown formatting from text
 */
function cleanMarkdownText(text: string): string {
  return text
    .replace(/\*\*([^*]+)\*\*/g, "$1") // Bold
    .replace(/\*([^*]+)\*/g, "$1") // Italic
    .replace(/`([^`]+)`/g, "$1") // Code
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1"); // Links
}

/**
 * BID Narrative PDF Document Component
 */
export function BIDNarrativePDF({
  narrative,
  clientReference,
}: BIDNarrativePDFProps) {
  const generatedDate = format(
    new Date(narrative.created_at),
    "dd MMMM yyyy 'at' HH:mm"
  );

  const lenderSnapshots = (narrative.lender_snapshots || []) as LenderSnapshot[];
  const ragSources = (narrative.rag_sources_used || []) as RAGSourceUsed[];
  const metrics = narrative.generation_metrics as GenerationMetrics | null;

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.title}>Best Interests Duty Narrative</Text>
          <Text style={styles.subtitle}>
            Client Reference: {clientReference} | Generated: {generatedDate}
          </Text>
        </View>

        {/* Commission Conflict Warning */}
        {narrative.has_commission_conflict && (
          <View style={styles.conflictWarning}>
            <Text style={styles.conflictWarningTitle}>
              Commission Conflict Disclosed
            </Text>
            <Text style={styles.conflictWarningText}>
              This recommendation includes a higher broker commission than some
              alternatives. See the Conflict Priority Disclosure section for
              justification of why this recommendation remains in the client's
              best interests.
            </Text>
          </View>
        )}

        {/* Main Content */}
        <View style={styles.section}>
          {parseMarkdownToComponents(narrative.full_markdown)}
        </View>

        {/* Compliance Notice */}
        <View style={styles.complianceNotice}>
          <Text style={styles.complianceNoticeTitle}>
            RG 273 Compliance Notice
          </Text>
          <Text style={styles.complianceNoticeText}>
            This narrative has been generated to demonstrate compliance with ASIC
            Regulatory Guide 273 Best Interests Duty requirements. The lender data
            and policy information reflects the state at the time of generation.
            This document should be reviewed by a qualified mortgage broker before
            being used for compliance purposes.
          </Text>
        </View>

        {/* Footer with page number */}
        <View style={styles.footer} fixed>
          <Text style={styles.footerText}>
            BID Narrative - {clientReference}
          </Text>
          <Text
            style={styles.pageNumber}
            render={({ pageNumber, totalPages }) =>
              `Page ${pageNumber} of ${totalPages}`
            }
          />
        </View>
      </Page>

      {/* Audit Trail Page */}
      <Page size="A4" style={styles.page}>
        <View style={styles.metadataSection}>
          <Text style={styles.metadataTitle}>Audit Trail & Metadata</Text>

          {/* Generation Info */}
          <View style={styles.metadataGrid}>
            <View style={styles.metadataItem}>
              <Text style={styles.metadataLabel}>Generated</Text>
              <Text style={styles.metadataValue}>{generatedDate}</Text>
            </View>
            <View style={styles.metadataItem}>
              <Text style={styles.metadataLabel}>Prompt Version</Text>
              <Text style={styles.metadataValue}>{narrative.prompt_version}</Text>
            </View>
            <View style={styles.metadataItem}>
              <Text style={styles.metadataLabel}>AI Model</Text>
              <Text style={styles.metadataValue}>{narrative.model_used}</Text>
            </View>
            <View style={styles.metadataItem}>
              <Text style={styles.metadataLabel}>Status</Text>
              <Text style={styles.metadataValue}>{narrative.status}</Text>
            </View>
          </View>

          {/* Generation Metrics */}
          {metrics && (
            <>
              <Text
                style={{
                  ...styles.sectionTitle,
                  fontSize: 11,
                  marginTop: 16,
                }}
              >
                Generation Performance
              </Text>
              <View style={styles.metadataGrid}>
                <View style={styles.metadataItem}>
                  <Text style={styles.metadataLabel}>Total Time</Text>
                  <Text style={styles.metadataValue}>
                    {(metrics.total_duration_ms / 1000).toFixed(1)}s
                  </Text>
                </View>
                <View style={styles.metadataItem}>
                  <Text style={styles.metadataLabel}>AI Generation</Text>
                  <Text style={styles.metadataValue}>
                    {(metrics.ai_generation_ms / 1000).toFixed(1)}s
                  </Text>
                </View>
                <View style={styles.metadataItem}>
                  <Text style={styles.metadataLabel}>Context Fetch</Text>
                  <Text style={styles.metadataValue}>
                    {(metrics.context_fetch_ms / 1000).toFixed(1)}s
                  </Text>
                </View>
                <View style={styles.metadataItem}>
                  <Text style={styles.metadataLabel}>Tokens Used</Text>
                  <Text style={styles.metadataValue}>
                    {metrics.total_tokens.toLocaleString()}
                  </Text>
                </View>
              </View>
              <Text style={{ ...styles.paragraph, fontSize: 8, color: "#718096" }}>
                Compared {metrics.lender_count} lenders, {metrics.product_count}{" "}
                products, {metrics.policy_chunks_count} policy documents
              </Text>
            </>
          )}

          {/* Lender Snapshots */}
          {lenderSnapshots.length > 0 && (
            <>
              <Text
                style={{
                  ...styles.sectionTitle,
                  fontSize: 11,
                  marginTop: 16,
                }}
              >
                Product Data Snapshot (at time of generation)
              </Text>
              <View style={styles.table}>
                <View style={styles.tableHeader}>
                  <Text style={{ ...styles.tableHeaderCell, flex: 2 }}>
                    Lender
                  </Text>
                  <Text style={{ ...styles.tableHeaderCell, flex: 2 }}>
                    Product
                  </Text>
                  <Text style={styles.tableHeaderCell}>Rate</Text>
                  <Text style={styles.tableHeaderCell}>Comp. Rate</Text>
                </View>
                {lenderSnapshots.map((snapshot, idx) => (
                  <View key={idx} style={styles.tableRow}>
                    <Text style={{ ...styles.tableCell, flex: 2 }}>
                      {snapshot.lender_name}
                    </Text>
                    <Text style={{ ...styles.tableCell, flex: 2 }}>
                      {snapshot.product_name}
                    </Text>
                    <Text style={styles.tableCell}>
                      {snapshot.interest_rate}%
                    </Text>
                    <Text style={styles.tableCell}>
                      {snapshot.comparison_rate || "N/A"}%
                    </Text>
                  </View>
                ))}
              </View>
            </>
          )}

          {/* RAG Sources */}
          {ragSources.length > 0 && (
            <>
              <Text
                style={{
                  ...styles.sectionTitle,
                  fontSize: 11,
                  marginTop: 16,
                }}
              >
                Policy Documents Referenced
              </Text>
              <View style={styles.table}>
                <View style={styles.tableHeader}>
                  <Text style={{ ...styles.tableHeaderCell, flex: 3 }}>
                    Document
                  </Text>
                  <Text style={{ ...styles.tableHeaderCell, flex: 2 }}>
                    Policy Type
                  </Text>
                </View>
                {ragSources.map((source, idx) => (
                  <View key={idx} style={styles.tableRow}>
                    <Text style={{ ...styles.tableCell, flex: 3 }}>
                      {source.document_filename}
                    </Text>
                    <Text style={{ ...styles.tableCell, flex: 2 }}>
                      {source.policy_type}
                    </Text>
                  </View>
                ))}
              </View>
            </>
          )}
        </View>

        {/* Footer */}
        <View style={styles.footer} fixed>
          <Text style={styles.footerText}>
            BID Narrative - {clientReference} - Audit Trail
          </Text>
          <Text
            style={styles.pageNumber}
            render={({ pageNumber, totalPages }) =>
              `Page ${pageNumber} of ${totalPages}`
            }
          />
        </View>
      </Page>
    </Document>
  );
}
