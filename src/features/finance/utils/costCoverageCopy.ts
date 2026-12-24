import type { OperatingProfitReport } from "../types/finance.types";

export interface PlainCostCoverageNotice {
  title: string;
  description: string;
  isPartial: boolean;
}

/**
 * Translates technical COGS / cost coverage metadata into plain, owner-friendly
 * English so salon staff can understand profit accuracy without accounting jargon.
 */
export function getPlainCostCoverageNotice(
  report?: Partial<OperatingProfitReport> | null,
): PlainCostCoverageNotice | null {
  if (!report) return null;

  const inventoryCost = report.inventoryCost;
  if (inventoryCost && inventoryCost.isFullyValued === false) {
    const units = Number(inventoryCost.unvaluedConsumptionUnits || 0);
    const movements = Number(inventoryCost.unvaluedMovementsCount || 0);
    const formattedUnits = Number.isInteger(units)
      ? units.toString()
      : units.toFixed(2).replace(/\.?0+$/, "");

    return {
      isPartial: true,
      title: "Some product costs aren't recorded yet",
      description: `${formattedUnits} unit(s) used across ${movements} stock movement(s) didn't have a purchase price attached, so your profit total doesn't include those product costs yet. Missing prices are never treated as ₹0—add purchase prices in Inventory/Procurement for an exact profit figure.`,
    };
  }

  if (inventoryCost && inventoryCost.cogs > 0) {
    return {
      isPartial: false,
      title: "Profit Summary (Includes Product Costs)",
      description:
        "Your operating profit equals Net Revenue minus approved operating expenses, finalized staff payroll, and the cost of products used.",
    };
  }

  if (report.costCoverageNotice) {
    // Fallback if structured inventoryCost is absent in an older payload
    return {
      isPartial: !report.isCogsFullyValued,
      title: report.isCogsFullyValued
        ? "Profit Summary"
        : "Some product costs aren't recorded yet",
      description: report.isCogsFullyValued
        ? "Your operating profit equals Net Revenue minus approved operating expenses and finalized staff payroll."
        : "Some products used during this period didn't have a purchase price attached, so their cost isn't included in your profit total yet. Missing prices are never treated as ₹0.",
    };
  }

  return null;
}
