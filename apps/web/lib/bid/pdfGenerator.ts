import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

interface FinancialData {
  gross_annual_income: number;
  other_income_annual: number;
  monthly_living_expenses: number;
  existing_debt_monthly: number;
  credit_card_limits: number;
  dependents: number;
  has_hecs_debt: boolean;
}

/**
 * Generate PDF with financial data and scenario narrative
 * @param financialData - The financial assessment data
 * @param scenarioText - The generated scenario narrative text (optional)
 */
export const generatePDF = (
  financialData: FinancialData,
  scenarioText: string | null = null
): void => {
  // Ensure scenario text exists before generating
  if (scenarioText === null && !financialData) {
    console.error('Cannot generate PDF: No data provided');
    return;
  }

  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  const maxWidth = pageWidth - margin * 2;
  let yPosition = 20;

  // Header
  doc.setFontSize(20);
  doc.setTextColor(26, 54, 93); // Dark blue
  doc.text('Borrowing Capacity Assessment', margin, yPosition);
  yPosition += 15;

  // Subtitle with date
  doc.setFontSize(10);
  doc.setTextColor(100, 100, 100);
  doc.text(`Generated: ${new Date().toLocaleDateString('en-AU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })}`, margin, yPosition);
  yPosition += 10;

  // Divider line
  doc.setDrawColor(200, 200, 200);
  doc.line(margin, yPosition, pageWidth - margin, yPosition);
  yPosition += 10;

  // Financial Summary Table
  doc.setFontSize(14);
  doc.setTextColor(26, 54, 93);
  doc.text('Financial Summary', margin, yPosition);
  yPosition += 8;

  autoTable(doc, {
    startY: yPosition,
    head: [['Field', 'Value']],
    body: [
      ['Gross Annual Income', `$${financialData.gross_annual_income.toLocaleString()}`],
      ['Other Income (Annual)', `$${financialData.other_income_annual.toLocaleString()}`],
      ['Monthly Living Expenses', `$${financialData.monthly_living_expenses.toLocaleString()}`],
      ['Existing Debt (Monthly)', `$${financialData.existing_debt_monthly.toLocaleString()}`],
      ['Credit Card Limits', `$${financialData.credit_card_limits.toLocaleString()}`],
      ['Dependents', financialData.dependents.toString()],
      ['HECS/HELP Debt', financialData.has_hecs_debt ? 'Yes' : 'No'],
    ],
    theme: 'striped',
    headStyles: {
      fillColor: [26, 54, 93],
      textColor: 255,
      fontStyle: 'bold',
    },
    styles: {
      fontSize: 10,
      cellPadding: 5,
    },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 60 },
      1: { cellWidth: 60 },
    },
  });

  // Get the Y position after the table
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  yPosition = (doc as any).lastAutoTable.finalY + 15;

  // Assessment Parameters
  doc.setFontSize(12);
  doc.setTextColor(100, 100, 100);
  doc.text('Assessment Parameters:', margin, yPosition);
  yPosition += 6;
  doc.setFontSize(9);
  doc.text('• APRA Buffer: +3% on current rate', margin + 5, yPosition);
  yPosition += 5;
  doc.text('• Floor Rate: 5.5% minimum', margin + 5, yPosition);
  yPosition += 5;
  doc.text('• HEM Benchmark: $1,800 + ($300 × dependents)', margin + 5, yPosition);
  yPosition += 5;
  doc.text('• Credit Card Loading: 3.8% of limit as monthly liability', margin + 5, yPosition);
  yPosition += 5;
  doc.text('• DTI Cap: 6× gross income', margin + 5, yPosition);
  yPosition += 15;

  // Scenario Narrative Section (if provided)
  if (scenarioText !== null && scenarioText.trim().length > 0) {
    // Check if we need a new page
    if (yPosition > 220) {
      doc.addPage();
      yPosition = 20;
    }

    // Section Header
    doc.setFontSize(14);
    doc.setTextColor(26, 54, 93);
    doc.text('Scenario Analysis', margin, yPosition);
    yPosition += 10;

    // Split scenario text into paragraphs
    const paragraphs = scenarioText.split(/\n\n+/);

    doc.setFontSize(10);
    doc.setTextColor(45, 55, 72);

    for (const paragraph of paragraphs) {
      const trimmedParagraph = paragraph.trim();
      if (!trimmedParagraph) continue;

      // Check for section headers (lines starting with ## or ###)
      if (trimmedParagraph.startsWith('##')) {
        const headerText = trimmedParagraph.replace(/^#+\s*/, '');

        // Check if we need a new page
        if (yPosition > 260) {
          doc.addPage();
          yPosition = 20;
        }

        doc.setFontSize(12);
        doc.setTextColor(26, 54, 93);
        doc.setFont('helvetica', 'bold');
        doc.text(headerText, margin, yPosition);
        doc.setFont('helvetica', 'normal');
        yPosition += 8;
        doc.setFontSize(10);
        doc.setTextColor(45, 55, 72);
        continue;
      }

      // Clean markdown formatting
      const cleanedText = trimmedParagraph
        .replace(/\*\*([^*]+)\*\*/g, '$1')  // Remove bold
        .replace(/\*([^*]+)\*/g, '$1')      // Remove italic
        .replace(/`([^`]+)`/g, '$1')        // Remove code
        .replace(/^[-*]\s+/gm, '• ');       // Convert list markers to bullets

      // Use splitTextToSize to ensure text stays within margins
      const splitLines = doc.splitTextToSize(cleanedText, maxWidth - 10);

      // Check if we need a new page
      const lineHeight = 5;
      const requiredHeight = splitLines.length * lineHeight + 5;

      if (yPosition + requiredHeight > 280) {
        doc.addPage();
        yPosition = 20;
      }

      // Render the wrapped text
      doc.text(splitLines, margin, yPosition);
      yPosition += splitLines.length * lineHeight + 5;
    }
  }

  // Footer on each page
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(150, 150, 150);
    doc.text(
      `Page ${i} of ${pageCount}`,
      pageWidth / 2,
      doc.internal.pageSize.getHeight() - 10,
      { align: 'center' }
    );
    doc.text(
      'Generated by Bid Narrator - APRA Compliant Assessment',
      margin,
      doc.internal.pageSize.getHeight() - 10
    );
  }

  // Save the PDF
  const dateStr = new Date().toISOString().split('T')[0];
  doc.save(`Borrowing_Assessment_${dateStr}.pdf`);
};

/**
 * Generate PDF from capacity result and financial data
 * Convenience wrapper for simple capacity exports
 */
export const generateCapacityPDF = (
  financialData: FinancialData,
  estimatedCapacity: number
): void => {
  const scenarioSummary = `
## Estimated Borrowing Capacity

Based on the provided financial information and APRA-compliant serviceability calculations, the estimated borrowing capacity is:

**$${estimatedCapacity.toLocaleString()}**

This estimate takes into account:
- Net income after tax and HECS deductions
- Living expenses (using the higher of declared expenses or HEM benchmark)
- Existing debt commitments and credit card liability loading
- Interest rate stress testing with a 3% buffer above current rates
- Maximum debt-to-income ratio of 6x gross income

Note: This is an indicative estimate only. Actual borrowing capacity will vary based on individual lender policies, credit history, and other factors assessed during the formal application process.
  `.trim();

  generatePDF(financialData, scenarioSummary);
};
