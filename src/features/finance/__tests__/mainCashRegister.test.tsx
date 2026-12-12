import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import {
  formatPaiseCurrency,
  getBranchTodayDate,
  parseRupeesInputToPaise,
} from "@/lib/formatters";
import FinanceNavigation from "../components/FinanceNavigation";
import {
  canApproveClosure,
  getLatestCorrectionReason,
} from "../components/ClosureDetailsModal";
import CashRegisterMovementsPanel from "../components/CashRegisterMovementsPanel";
import {
  cashMovementSchema,
  confirmCashMovementReceiverSchema,
} from "../schemas/finance.schema";
import { useAuth } from "@/features/auth/hooks/useAuth";

vi.mock("@/features/auth/hooks/useAuth", () => ({
  useAuth: vi.fn(),
}));

vi.mock("../hooks/useCashRegister", () => ({
  useRecordCashMovement: vi.fn(() => ({
    mutate: vi.fn(),
    isPending: false,
  })),
  useConfirmCashMovementReceiver: vi.fn(() => ({
    mutate: vi.fn(),
    isPending: false,
  })),
}));

describe("Main Cash Register — Paise & Timezone Utilities", () => {
  it("parses valid decimal INR strings to exact integer paise", () => {
    expect(parseRupeesInputToPaise("0")).toBe(0);
    expect(parseRupeesInputToPaise("1250.50")).toBe(125050);
    expect(parseRupeesInputToPaise("100000000.00")).toBe(10_000_000_000);
  });

  it("rejects blank, negative, scientific notation, excess decimals, and > ₹10 Crore", () => {
    expect(parseRupeesInputToPaise("")).toBeNull();
    expect(parseRupeesInputToPaise("   ")).toBeNull();
    expect(parseRupeesInputToPaise("-10")).toBeNull();
    expect(parseRupeesInputToPaise("1e5")).toBeNull();
    expect(parseRupeesInputToPaise("10.123")).toBeNull();
    expect(parseRupeesInputToPaise("100000000.01")).toBeNull();
  });

  it("formats integer paise to INR currency", () => {
    const formatted = formatPaiseCurrency(125050);
    expect(formatted).toContain("1,250.50");
  });

  it("returns YYYY-MM-DD in branch timezone", () => {
    const today = getBranchTodayDate("Asia/Kolkata");
    expect(today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe("Main Cash Register — Permission-Driven Navigation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it("shows only Daily Register Closing for finance.cash_register.view", () => {
    (useAuth as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
      user: {
        role: "staff",
        permissions: ["finance.cash_register.view"],
      },
    });

    render(
      <FinanceNavigation activeTab="daily-closing" onSelectTab={vi.fn()} />
    );

    expect(screen.getByText("Daily Register Closing")).toBeTruthy();
    expect(screen.queryByText("Financial Overview")).toBeNull();
    expect(screen.queryByText("Operating Expenses")).toBeNull();
    expect(screen.queryByText("Payroll Costs")).toBeNull();
  });
});

describe("Main Cash Register — Returned Correction Workflow", () => {
  it("does not expose approval eligibility while correction is required", () => {
    const closure = {
      status: "correction_required",
      revisionHistory: [
        {
          revisionNumber: 1,
          revisionType: "submitted_correction",
          actionAt: "2026-12-12T04:48:45.669Z",
          reason: "Recount physical cash and verify safe transfer slip.",
        },
      ],
    };

    expect(canApproveClosure(closure as never)).toBe(false);
  });

  it("returns the latest saved manager correction reason", () => {
    const closure = {
      status: "correction_required",
      revisionHistory: [
        {
          revisionNumber: 1,
          revisionType: "submitted_correction",
          actionAt: "2026-12-12T04:48:45.669Z",
          reason: "Recount physical cash.",
        },
        {
          revisionNumber: 2,
          revisionType: "submitted_correction",
          actionAt: "2026-12-12T05:00:00.000Z",
          reason: "Verify the safe transfer slip.",
        },
      ],
    };

    expect(getLatestCorrectionReason(closure as never)).toBe(
      "Verify the safe transfer slip.",
    );
  });

  it("allows approval only after the closure is resubmitted", () => {
    expect(canApproveClosure({ status: "submitted" } as never)).toBe(true);
  });
});

describe("Main Cash Register — Movement Receiver Contract", () => {
  it("keeps an unconfirmed receiver as pending without pretending evidence exists", () => {
    const parsed = cashMovementSchema.parse({
      type: "transfer_to_safe",
      amount: "200.00",
      destination: "Branch Safe",
      reason: "Mid-day safe drop",
      receiverConfirmed: false,
      receiverName: "",
      receiverConfirmationNote: "",
    });

    expect(parsed.receiverConfirmed).toBe(false);
  });

  it("accepts explicit receiver confirmation fields", () => {
    const parsed = cashMovementSchema.parse({
      type: "transfer_to_safe",
      amount: "200.00",
      destination: "Branch Safe",
      reason: "Mid-day safe drop",
      receiverConfirmed: true,
      receiverName: "Safe Receiver",
      receiverConfirmationNote: "Verified physical receipt",
    });

    expect(parsed.receiverConfirmed).toBe(true);
    expect(parsed.receiverName).toBe("Safe Receiver");
  });

  it("requires a separate actual receiver name for post-record confirmation", () => {
    expect(() =>
      confirmCashMovementReceiverSchema.parse({
        receiverName: "",
        confirmationNote: "",
        idempotencyKey: "confirm-invalid",
      })
    ).toThrow();

    expect(
      confirmCashMovementReceiverSchema.parse({
        receiverName: "Safe Receiver",
        confirmationNote: "Receipt verified",
        idempotencyKey: "confirm-valid",
      }).receiverName
    ).toBe("Safe Receiver");
  });
});

describe("Main Cash Register — Movement Receiver UI", () => {
  afterEach(() => cleanup());

  it("shows Confirm Receipt for a pending movement to an authorized user", () => {
    (useAuth as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
      user: {
        id: "manager-1",
        name: "Bikram Negi",
        permissions: ["finance.edit"],
      },
    });

    render(
      <CashRegisterMovementsPanel
        businessDate="2026-12-12"
        movements={[
          {
            _id: "movement-1",
            branchId: "indiranagar",
            businessDate: "2026-12-12",
            type: "transfer_to_safe",
            amountPaise: 20000,
            destination: "Branch Safe",
            reason: "Mid-day safe drop",
            occurredAt: "2026-12-12T04:45:47.185Z",
            receiverConfirmation: {
              confirmed: false,
              confirmedByName: "",
              confirmedAt: undefined,
              confirmationNote: "",
            },
          },
        ]}
        totalOutPaise={20000}
        canRecordMovement={true}
        isRegisterEditable={true}
        canConfirmReceiver={true}
      />
    );

    expect(screen.getByRole("button", { name: "Confirm Receipt" })).toBeTruthy();
  });

  it("hides Confirm Receipt without finance.edit permission", () => {
    (useAuth as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
      user: {
        id: "viewer-1",
        name: "Viewer",
        permissions: ["finance.cash_register.view"],
      },
    });

    render(
      <CashRegisterMovementsPanel
        businessDate="2026-12-12"
        movements={[
          {
            _id: "movement-1",
            branchId: "indiranagar",
            businessDate: "2026-12-12",
            type: "transfer_to_safe",
            amountPaise: 20000,
            destination: "Branch Safe",
            reason: "Mid-day safe drop",
            occurredAt: "2026-12-12T04:45:47.185Z",
            receiverConfirmation: {
              confirmed: false,
              confirmedByName: "",
            },
          },
        ]}
        totalOutPaise={20000}
        canRecordMovement={false}
        isRegisterEditable={false}
        canConfirmReceiver={true}
      />
    );

    expect(screen.queryByRole("button", { name: "Confirm Receipt" })).toBeNull();
  });

  it("shows confirmed receiver identity and timestamp without duplicate action", () => {
    (useAuth as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
      user: {
        id: "manager-1",
        name: "Bikram Negi",
        permissions: ["finance.edit"],
      },
    });

    render(
      <CashRegisterMovementsPanel
        businessDate="2026-12-12"
        movements={[
          {
            _id: "movement-2",
            branchId: "indiranagar",
            businessDate: "2026-12-12",
            type: "transfer_to_safe",
            amountPaise: 20000,
            destination: "Branch Safe",
            reason: "Mid-day safe drop",
            occurredAt: "2026-12-12T04:45:47.185Z",
            receiverConfirmation: {
              confirmed: true,
              receiverName: "Safe Receiver",
              confirmedByName: "Bikram Negi",
              confirmedAt: "2026-12-12T06:30:00.000Z",
              confirmationNote: "Receipt verified",
            },
          },
        ]}
        totalOutPaise={20000}
        canRecordMovement={false}
        isRegisterEditable={false}
        canConfirmReceiver={true}
      />
    );

    expect(screen.getByText(/Receiver: Safe Receiver/)).toBeTruthy();
    expect(screen.getByText(/Confirmed by: Bikram Negi/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Confirm Receipt" })).toBeNull();
  });

  it("does not grant Finance tabs for finance.create alone", () => {
    (useAuth as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
      user: {
        role: "cashier",
        permissions: ["finance.create"],
      },
    });

    render(
      <FinanceNavigation activeTab="daily-closing" onSelectTab={vi.fn()} />
    );

    expect(screen.queryByText("Daily Register Closing")).toBeNull();
    expect(screen.queryByText("Financial Overview")).toBeNull();
  });
});
