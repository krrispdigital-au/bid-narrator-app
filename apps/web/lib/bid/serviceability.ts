/**
 * APRA-Compliant Serviceability Calculator
 * * Logic:
 * 1. Net Income: Gross - Tax - HECS
 * 2. Expenses: Max(Declared, HEM Benchmark)
 * 3. Liabilities: Existing Debts + Credit Card Limits (3.8% monthly loading)
 * 4. Stress Test: Calc PV of Surplus at (Rate + 3%) or Floor (5.5%)
 */

interface FinancialData {
  gross_annual_income: number;
  other_income_annual: number;
  monthly_living_expenses: number;
  existing_debt_monthly: number;
  credit_card_limits: number;
  dependents: number;
  has_hecs_debt: boolean;
}

const APRA_BUFFER = 0.03;       // 3% Buffer
const FLOOR_RATE = 0.055;       // 5.5% Floor
const BASE_HEM = 1800;          // Single Adult Benchmark
const DEP_HEM_ADDON = 300;      // Per Child Add-on

export const calculateCompliantCapacity = (
  data: FinancialData,
  currentInterestRate: number = 0.065
): number => {

  // 1. Income Shading (80% of variable/other income)
  const assessableGross = data.gross_annual_income + (data.other_income_annual * 0.8);

  // 2. Tax & HECS (Simplified 2024/25 AU Resident Rates)
  const annualTax = calculateTax(assessableGross);
  const annualHecs = data.has_hecs_debt ? calculateHecs(assessableGross) : 0;
  const netMonthlyIncome = (assessableGross - annualTax - annualHecs) / 12;

  // 3. HEM & Expense Floor
  const hemBenchmark = BASE_HEM + (data.dependents * DEP_HEM_ADDON);
  const assessedExpenses = Math.max(data.monthly_living_expenses, hemBenchmark);

  // 4. Liability Loading (Cards assessed at 3.8% of LIMIT)
  const cardCommitment = data.credit_card_limits * 0.038;
  const totalOutgoings = assessedExpenses + data.existing_debt_monthly + cardCommitment;

  // 5. Monthly Surplus
  const monthlySurplus = netMonthlyIncome - totalOutgoings;

  if (monthlySurplus <= 0) return 0;

  // 6. Borrowing Capacity (Present Value of Surplus)
  const assessmentRate = Math.max(currentInterestRate + APRA_BUFFER, FLOOR_RATE);
  const r = assessmentRate / 12;
  const n = 30 * 12; // 30 Years

  const capacity = monthlySurplus * ((1 - Math.pow(1 + r, -n)) / r);

  // 7. DTI Cap (Max 6x Gross Income)
  const maxDTI = assessableGross * 6;

  return Math.round(Math.min(capacity, maxDTI));
};

// --- Helpers ---

function calculateTax(income: number): number {
    if (income <= 18200) return 0;
    if (income <= 45000) return (income - 18200) * 0.19;
    if (income <= 120000) return 5092 + (income - 45000) * 0.325;
    if (income <= 180000) return 29467 + (income - 120000) * 0.37;
    return 51667 + (income - 180000) * 0.45;
}

function calculateHecs(income: number): number {
    if (income < 51550) return 0;
    if (income < 60000) return income * 0.01;
    if (income < 80000) return income * 0.035;
    if (income < 100000) return income * 0.06;
    return income * 0.10; // Cap at 10% for high earners
}
