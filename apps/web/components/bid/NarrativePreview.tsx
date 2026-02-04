"use client";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertTriangle, CheckCircle, FileText, Clock, Zap, Database, Cpu } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import type { BidNarrative, GenerationMetrics } from "@/lib/drizzle/schema/bid_narratives";

interface NarrativePreviewProps {
  narrative: BidNarrative;
  showMetadata?: boolean;
}

export function NarrativePreview({
  narrative,
  showMetadata = true,
}: NarrativePreviewProps) {
  return (
    <div className="space-y-6">
      {/* Header with conflict warning */}
      {narrative.has_commission_conflict && (
        <Card className="border-orange-200 bg-orange-50 dark:border-orange-900 dark:bg-orange-950">
          <CardContent className="py-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 text-orange-600 mt-0.5" />
              <div className="space-y-1">
                <p className="font-medium text-orange-800 dark:text-orange-200">
                  Commission Conflict Disclosed
                </p>
                <p className="text-sm text-orange-700 dark:text-orange-300">
                  This recommendation includes a higher broker commission than some
                  alternatives. See the disclosure section below for justification.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Main narrative content */}
      <Card>
        <CardContent className="pt-6">
          <article className="prose prose-sm dark:prose-invert max-w-none">
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              components={{
                // Custom table styling - overflow-x-auto and break-words prevent layout breaks
                table: ({ children }) => (
                  <div className="overflow-x-auto my-4 rounded-md border border-border">
                    <table className="min-w-full border-collapse table-auto">
                      {children}
                    </table>
                  </div>
                ),
                thead: ({ children }) => (
                  <thead className="bg-muted">{children}</thead>
                ),
                th: ({ children }) => (
                  <th className="border border-border px-3 py-2 text-left text-sm font-medium break-words">
                    {children}
                  </th>
                ),
                td: ({ children }) => (
                  <td className="border border-border px-3 py-2 text-sm break-words align-top">
                    {children}
                  </td>
                ),
                // Custom heading styling
                h1: ({ children }) => (
                  <h1 className="text-2xl font-bold mt-0 mb-4">{children}</h1>
                ),
                h2: ({ children }) => (
                  <h2 className="text-xl font-semibold mt-6 mb-3 pb-2 border-b">
                    {children}
                  </h2>
                ),
                h3: ({ children }) => (
                  <h3 className="text-lg font-medium mt-4 mb-2">{children}</h3>
                ),
                // Custom list styling
                ul: ({ children }) => (
                  <ul className="list-disc pl-5 my-2 space-y-1">{children}</ul>
                ),
                ol: ({ children }) => (
                  <ol className="list-decimal pl-5 my-2 space-y-1">{children}</ol>
                ),
                li: ({ children }) => <li className="text-sm">{children}</li>,
                // Custom paragraph styling
                p: ({ children }) => <p className="my-2 text-sm">{children}</p>,
                // Custom strong styling for emphasis
                strong: ({ children }) => (
                  <strong className="font-semibold">{children}</strong>
                ),
                // Custom blockquote for highlights
                blockquote: ({ children }) => (
                  <blockquote className="border-l-4 border-primary pl-4 my-4 italic bg-muted/50 py-2 pr-4 rounded-r">
                    {children}
                  </blockquote>
                ),
                // Custom code styling
                code: ({ children, className }) => {
                  const isInline = !className;
                  return isInline ? (
                    <code className="bg-muted px-1.5 py-0.5 rounded text-xs font-mono">
                      {children}
                    </code>
                  ) : (
                    <code className={className}>{children}</code>
                  );
                },
                // Custom hr styling
                hr: () => <hr className="my-6 border-border" />,
              }}
            >
              {narrative.full_markdown}
            </ReactMarkdown>
          </article>
        </CardContent>
      </Card>

      {/* Metadata section */}
      {showMetadata && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <FileText className="h-5 w-5" />
              Audit Metadata
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <p className="text-sm text-muted-foreground">Generated</p>
                <p className="font-medium">
                  {formatDistanceToNow(new Date(narrative.created_at), {
                    addSuffix: true,
                  })}
                </p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Prompt Version</p>
                <p className="font-medium">{narrative.prompt_version}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Model</p>
                <p className="font-medium">{narrative.model_used}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Status</p>
                <Badge
                  variant={
                    narrative.status === "generated" ||
                    narrative.status === "approved" ||
                    narrative.status === "exported"
                      ? "default"
                      : "secondary"
                  }
                >
                  {narrative.status === "generated" ||
                  narrative.status === "approved" ||
                  narrative.status === "exported" ? (
                    <CheckCircle className="h-3 w-3 mr-1" />
                  ) : (
                    <Clock className="h-3 w-3 mr-1" />
                  )}
                  {narrative.status}
                </Badge>
              </div>
            </div>

            {/* RAG Sources */}
            {narrative.rag_sources_used &&
              (narrative.rag_sources_used as Array<{ document_filename: string; policy_type: string }>)
                .length > 0 && (
                <div className="pt-4 border-t">
                  <p className="text-sm text-muted-foreground mb-2">
                    Policy Documents Referenced
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {(
                      narrative.rag_sources_used as Array<{
                        document_filename: string;
                        policy_type: string;
                      }>
                    ).map((source, idx) => (
                      <Badge key={idx} variant="outline">
                        {source.document_filename} ({source.policy_type})
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

            {/* Lender Snapshots */}
            {narrative.lender_snapshots &&
              (narrative.lender_snapshots as Array<{ lender_name: string; product_name: string; interest_rate: string }>)
                .length > 0 && (
                <div className="pt-4 border-t">
                  <p className="text-sm text-muted-foreground mb-2">
                    Product Data Snapshot (at time of generation)
                  </p>
                  <div className="text-xs text-muted-foreground bg-muted/50 rounded p-3 overflow-x-auto">
                    <table className="min-w-full">
                      <thead>
                        <tr>
                          <th className="text-left pr-4">Lender</th>
                          <th className="text-left pr-4">Product</th>
                          <th className="text-right">Rate</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(
                          narrative.lender_snapshots as Array<{
                            lender_name: string;
                            product_name: string;
                            interest_rate: string;
                          }>
                        ).map((snapshot, idx) => (
                          <tr key={idx}>
                            <td className="pr-4">{snapshot.lender_name}</td>
                            <td className="pr-4">{snapshot.product_name}</td>
                            <td className="text-right">
                              {snapshot.interest_rate}%
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

            {/* Generation Metrics */}
            {narrative.generation_metrics && (
              <div className="pt-4 border-t">
                <p className="text-sm text-muted-foreground mb-3 flex items-center gap-2">
                  <Zap className="h-4 w-4" />
                  Generation Performance
                </p>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  {(() => {
                    const metrics = narrative.generation_metrics as GenerationMetrics;
                    return (
                      <>
                        <div className="bg-muted/50 rounded p-3">
                          <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-1">
                            <Clock className="h-3 w-3" />
                            Total Time
                          </div>
                          <p className="font-medium text-sm">
                            {(metrics.total_duration_ms / 1000).toFixed(1)}s
                          </p>
                        </div>
                        <div className="bg-muted/50 rounded p-3">
                          <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-1">
                            <Cpu className="h-3 w-3" />
                            AI Generation
                          </div>
                          <p className="font-medium text-sm">
                            {(metrics.ai_generation_ms / 1000).toFixed(1)}s
                          </p>
                        </div>
                        <div className="bg-muted/50 rounded p-3">
                          <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-1">
                            <Database className="h-3 w-3" />
                            Context Fetch
                          </div>
                          <p className="font-medium text-sm">
                            {(metrics.context_fetch_ms / 1000).toFixed(1)}s
                          </p>
                        </div>
                        <div className="bg-muted/50 rounded p-3">
                          <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-1">
                            <Zap className="h-3 w-3" />
                            Tokens Used
                          </div>
                          <p className="font-medium text-sm">
                            {metrics.total_tokens.toLocaleString()}
                          </p>
                        </div>
                      </>
                    );
                  })()}
                </div>
                <p className="text-xs text-muted-foreground mt-2">
                  {(() => {
                    const metrics = narrative.generation_metrics as GenerationMetrics;
                    return `Compared ${metrics.lender_count} lenders, ${metrics.product_count} products, ${metrics.policy_chunks_count} policy documents`;
                  })()}
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
