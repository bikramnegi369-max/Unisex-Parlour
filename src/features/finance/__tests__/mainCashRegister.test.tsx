import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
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
import ClosureDetailsModal from "../components/ClosureDetailsModal";
import ClosureHistoryTable from "../components/ClosureHistoryTable";
import DayClosureForm from "../components/DayClosureForm";
import CashRegisterMovementsPanel from "../components/CashRegisterMovementsPanel";
import {
  cashMovementSchema,
  confirmCashMovementReceiverSchema,
} from "../schemas/finance.schema";
import { useDayClosures } from "../hooks";
import {
  useCashRegisterMovements,
  useCashRegisterStatus,
  useCorrectOpeningCash,
} from "../hooks/useCashRegister";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { useBranchContext } from "@/hooks/useBranchContext";
import { toast } from "sonner";

vi.mock("@/features/auth/hooks/useAuth", () => ({
  useAuth: vi.fn(),
}));

vi.mock("@/hooks/useBranchContext", () => ({
  useBranchContext: vi.fn(),
}));

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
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
  useReopenApprovedClosure: vi.fn(() => ({
    mutate: vi.fn(),
    isPending: false,
  })),
  useReturnClosureForCorrection: vi.fn(() => ({
    mutate: vi.fn(),
    isPending: false,
  })),
  useCashRegisterStatus: vi.fn(),
  useCashRegisterMovements: vi.fn(),
  useCloseCashRegister: vi.fn(() => ({
    mutate: vi.fn(),
    isPending: false,
  })),
  useResolveCarryForwardDrift: vi.fn(() => ({
    mutate: vi.fn(),
    isPending: false,
  })),
  useCorrectOpeningCash: vi.fn(),
  useInitializeCashRegister: vi.fn(() => ({
    mutate: vi.fn(),
    isPending: false,
  })),
}));

vi.mock("../hooks", () => ({
  useApproveDayClosure: vi.fn(() => ({
    mutate: vi.fn(),
    isPending: false,
  })),
  useDayClosures: vi.fn(),
}));

describe("Main Cash Register — Paise & Timezone Utilities", () => {
  it("parses valid decimal INR strings to exact integer paise", () => {
    expect(parseRupeesInputToPaise("0")).toBe(0);
    expect(parseRupeesInputToPaise("1250.50")).toBe(125050);
    expect(parseRupeesInputToPaise("100000000.00")).toBe(10_000_000_000);
  });

  describe("Main Cash Register — Opening Correction", () => {
    afterEach(() => cleanup());

    const mockOpenRegister = (
      status = "open",
      permissions = ["finance.edit"]
    ) => {
      const statusRefetch = vi.fn();
      const movementsRefetch = vi.fn();

      vi.mocked(useBranchContext).mockReturnValue({
        currentBranch: {
          id: "branch-1",
          name: "Indiranagar",
          timezone: "Asia/Kolkata",
        },
        isAllBranchesSelected: false,
      } as never);
      (useAuth as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
        user: {
          id: "manager-1",
          name: "Manager",
          permissions,
        },
      });
      vi.mocked(useCashRegisterStatus).mockReturnValue({
        data: {
          businessDate: "2026-12-17",
          timezone: "Asia/Kolkata",
          isInitialized: true,
          previousApprovedClosure: {
            id: "source-closure",
            businessDate: "2026-12-16",
            remainingRegisterCashPaise: 700000,
          },
          currentClosure: {
            _id: "open-closure",
            branchId: "branch-1",
            businessDate: "2026-12-17",
            status,
            opening: {
              expectedOpeningCashPaise: 717600,
              physicalOpeningCashPaise: 717600,
              openingDeltaPaise: 0,
              previousClosureId: "source-closure",
            },
            carryForwardDrift: {
              hasUnresolvedDrift: true,
              revisedPreviousRemainingPaise: 700000,
              driftDeltaPaise: -17600,
            },
            revisionHistory: [],
            systemTotals: {
              cash: 0,
              card: 0,
              upi: 0,
              other: 0,
              total: 0,
              cashRefunds: 0,
            },
            physicalCounts: {
              cash: 0,
              card: 0,
              upi: 0,
              other: 0,
              total: 0,
            },
            discrepancies: {},
          },
          liveTotalsPaise: {
            cashSalesPaise: 0,
            cashRefundsPaise: 0,
            transfersOutPaise: 0,
            cardPaise: 0,
            upiPaise: 0,
            otherPaise: 0,
          },
        },
        isLoading: false,
        isError: false,
        refetch: statusRefetch,
      } as never);
      vi.mocked(useCashRegisterMovements).mockReturnValue({
        data: { movements: [], totalOutPaise: 0 },
        isLoading: false,
        refetch: movementsRefetch,
      } as never);

      return { statusRefetch, movementsRefetch };
    };

    it("shows the manager opening correction action and original/corrected values", () => {
      mockOpenRegister();
      vi.mocked(useCorrectOpeningCash).mockReturnValue({
        mutate: vi.fn(),
        isPending: false,
      } as never);

      render(<DayClosureForm />);

      expect(
        screen.getAllByRole("button", { name: "Correct Opening Cash" })
      ).toHaveLength(1);
      expect(
        screen.queryByRole("button", { name: "Acknowledge & Resolve Drift" })
      ).toBeNull();
      expect(
        screen.queryByPlaceholderText(
          "Enter manager resolution note (min 10 characters)..."
        )
      ).toBeNull();

      fireEvent.click(
        screen.getByRole("button", { name: "Correct Opening Cash" })
      );

      const dialog = within(screen.getByRole("dialog"));
      expect(
        dialog.getByText("Previous approved closure actual remaining cash")
      ).toBeTruthy();
      expect(dialog.getByText("Current opening")).toBeTruthy();
      expect(dialog.getByText("Proposed correction")).toBeTruthy();
      expect(dialog.getAllByText(formatPaiseCurrency(717600))).toHaveLength(2);
      expect(dialog.getAllByText(formatPaiseCurrency(700000))).toHaveLength(3);
      expect(dialog.getByText(formatPaiseCurrency(0))).toBeTruthy();
    });

    it("keeps opening correction unavailable for a locked closure", () => {
      mockOpenRegister("submitted");
      vi.mocked(useCorrectOpeningCash).mockReturnValue({
        mutate: vi.fn(),
        isPending: false,
      } as never);

      render(<DayClosureForm />);

      expect(
        screen.queryByRole("button", { name: "Correct Opening Cash" })
      ).toBeNull();
    });

    it("hides the action without finance.edit permission", () => {
      mockOpenRegister("open", ["finance.cash_register.view"]);
      vi.mocked(useCorrectOpeningCash).mockReturnValue({
        mutate: vi.fn(),
        isPending: false,
      } as never);

      render(<DayClosureForm />);

      expect(
        screen.queryByRole("button", { name: "Correct Opening Cash" })
      ).toBeNull();
    });

    it("requires a correction reason before submission", async () => {
      const mutate = vi.fn();
      mockOpenRegister();
      vi.mocked(useCorrectOpeningCash).mockReturnValue({
        mutate,
        isPending: false,
      } as never);

      render(<DayClosureForm />);
      fireEvent.click(
        screen.getByRole("button", { name: "Correct Opening Cash" })
      );
      fireEvent.click(
        screen.getByRole("button", { name: "Confirm Opening Correction" })
      );

      expect(
        await screen.findByText(
          "Correction reason must be at least 10 characters"
        )
      ).toBeTruthy();
      expect(mutate).not.toHaveBeenCalled();
    });

    it("disables confirmation while the correction is pending", () => {
      mockOpenRegister();
      vi.mocked(useCorrectOpeningCash).mockReturnValue({
        mutate: vi.fn(),
        isPending: true,
      } as never);

      render(<DayClosureForm />);
      fireEvent.click(
        screen.getByRole("button", { name: "Correct Opening Cash" })
      );

      expect(
        (screen.getByRole("button", {
          name: "Correcting...",
        }) as HTMLButtonElement).disabled
      ).toBe(true);
    });

    it("submits once and handles success and API errors", async () => {
      const { statusRefetch, movementsRefetch } = mockOpenRegister();
      const mutate = vi.fn();
      vi.mocked(useCorrectOpeningCash).mockReturnValue({
        mutate,
        isPending: false,
      } as never);

      render(<DayClosureForm />);
      fireEvent.click(
        screen.getByRole("button", { name: "Correct Opening Cash" })
      );
      fireEvent.change(screen.getByLabelText(/Correction Reason/), {
        target: {
          value: "Corrected to the Dec 16 approved remaining cash.",
        },
      });
      fireEvent.click(
        screen.getByRole("button", { name: "Confirm Opening Correction" })
      );

      await waitFor(() =>
        expect(mutate).toHaveBeenCalledWith(
          {
            id: "open-closure",
            payload: {
              correctedOpeningCashPaise: 700000,
              correctionReason:
                "Corrected to the Dec 16 approved remaining cash.",
            },
          },
          expect.any(Object)
        )
      );
      expect(mutate).toHaveBeenCalledTimes(1);

      const options = mutate.mock.calls[0][1];
      options.onSuccess();
      expect(toast.success).toHaveBeenCalled();
      expect(statusRefetch).toHaveBeenCalled();
      expect(movementsRefetch).toHaveBeenCalled();

      options.onError({
        response: { data: { message: "Correction rejected" } },
      });
      expect(toast.error).toHaveBeenCalledWith("Correction rejected");
    });
  });

  describe("Main Cash Register — Future Business Date", () => {
    afterEach(() => cleanup());

    it("limits the closing date to the branch today and rejects future input", () => {
      const branchToday = getBranchTodayDate("Asia/Kolkata");

      vi.mocked(useBranchContext).mockReturnValue({
        currentBranch: {
          id: "branch-1",
          name: "Indiranagar",
          timezone: "Asia/Kolkata",
        },
        isAllBranchesSelected: false,
      } as never);
      (useAuth as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
        user: {
          id: "cashier-1",
          name: "Cashier",
          permissions: ["finance.create"],
        },
      });
      vi.mocked(useCashRegisterStatus).mockReturnValue({
        data: {
          businessDate: branchToday,
          timezone: "Asia/Kolkata",
          isInitialized: false,
          legacyReference: null,
        },
        isLoading: false,
        isError: false,
        refetch: vi.fn(),
      } as never);
      vi.mocked(useCashRegisterMovements).mockReturnValue({
        data: undefined,
        isLoading: false,
      } as never);

      render(<DayClosureForm />);

      const dateInput = screen.getByLabelText("Business Date:");
      expect(dateInput.getAttribute("max")).toBe(branchToday);

      fireEvent.change(dateInput, { target: { value: "2099-12-31" } });
      expect((dateInput as HTMLInputElement).value).toBe(branchToday);
    });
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

  describe("Main Cash Register — Closure Opening Audit", () => {
    afterEach(() => cleanup());

    const createClosure = (overrides: Record<string, unknown> = {}) => ({
      id: "closure-1",
      businessDate: "2026-12-12",
      branchTimezone: "Asia/Kolkata",
      branchId: { id: "branch-1", name: "Indiranagar" },
      systemTotals: {
        cash: 0,
        card: 0,
        upi: 0,
        other: 0,
        totalCollected: 0,
        totalRefunded: 0,
        netExpected: 0,
      },
      physicalCounts: {
        cash: 0,
        card: 0,
        upi: 0,
        other: 0,
        totalCounted: 0,
      },
      discrepancy: {
        cashDelta: 0,
        cardDelta: 0,
        upiDelta: 0,
        otherDelta: 0,
        totalDelta: 0,
        reason: "",
      },
      reconciliationResult: "balanced",
      status: "submitted",
      submittedBy: { id: "operator-1", name: "Cashier" },
      submittedAt: "2026-12-12T08:00:00.000Z",
      opening: {
        expectedOpeningCashPaise: 420000,
        physicalOpeningCashPaise: 400000,
        openingDeltaPaise: -20000,
        openingDiscrepancyReason: "₹200 short at morning count",
        managerOverrideReason: "Previous closure gap verified",
        openedBy: {
          id: "operator-1",
          name: "Opening Operator",
          email: "operator@example.com",
        },
        openedAt: "2026-12-12T03:15:00.000Z",
      },
      revisionHistory: [],
      createdAt: "2026-12-12T03:15:00.000Z",
      updatedAt: "2026-12-12T08:00:00.000Z",
      ...overrides,
    });

    describe("Main Cash Register — Closure History Submitted By", () => {
      afterEach(() => cleanup());

      const renderHistory = (closure: Record<string, unknown>) => {
        (useAuth as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
          user: {
            id: "manager-1",
            name: "Manager",
            permissions: ["finance.edit"],
          },
        });

        vi.mocked(useDayClosures).mockReturnValue({
          data: {
            items: [closure],
            pagination: {
              page: 1,
              limit: 10,
              total: 1,
              totalPages: 1,
            },
          },
          isLoading: false,
          isError: false,
          refetch: vi.fn(),
        } as never);

        render(<ClosureHistoryTable />);
      };

      it("shows Not submitted for an open register entry", () => {
        renderHistory(
          createClosure({
            status: "open",
            submittedBy: null,
            submittedAt: null,
          }),
        );

        expect(screen.getByText("Not submitted")).toBeTruthy();
        expect(screen.queryByText("Unknown user")).toBeNull();
      });

      it("shows Unknown user when a submitted closure lacks submitter data", () => {
        renderHistory(
          createClosure({
            status: "submitted",
            submittedBy: null,
            submittedAt: null,
          }),
        );

        expect(screen.getByText("Unknown user")).toBeTruthy();
        expect(screen.queryByText("Cashier")).toBeNull();
      });

      it("uses Review to open approved closure reconciliation without a duplicate Sign-off action", () => {
        renderHistory(
          createClosure({
            status: "approved",
            approvedBy: {
              id: "manager-1",
              name: "Manager",
              email: "manager@example.com",
            },
            approvedAt: "2026-12-12T09:00:00.000Z",
          }),
        );

        expect(screen.queryByRole("button", { name: "Sign-off" })).toBeNull();

        fireEvent.click(screen.getByRole("button", { name: "Review" }));

        expect(screen.getByText("Opening Reconciliation")).toBeTruthy();
        expect(
          screen.getByText("Audited Reopen (Late Transactions / Corrections)")
        ).toBeTruthy();
      });
    });

    it("shows an opening discrepancy in manager review when closing is balanced", () => {
      (useAuth as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
        user: {
          id: "manager-1",
          name: "Manager",
          permissions: ["finance.edit"],
        },
      });

      render(
        <ClosureDetailsModal
          closure={createClosure() as never}
          isOpen={true}
          onClose={vi.fn()}
          onUpdated={vi.fn()}
        />
      );

      expect(screen.getByText("Opening Reconciliation")).toBeTruthy();
      expect(screen.getByText("Manager Final Sign-Off & Lock")).toBeTruthy();
      expect(screen.getByText(formatPaiseCurrency(-20000))).toBeTruthy();
      expect(screen.getByText("₹200 short at morning count")).toBeTruthy();
    });

    it("renders approved historical closures without opening discrepancy fields", () => {
      (useAuth as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
        user: {
          id: "manager-1",
          name: "Manager",
          permissions: ["finance.edit"],
        },
      });

      render(
        <ClosureDetailsModal
          closure={
            createClosure({
              status: "approved",
              approvedBy: {
                id: "manager-1",
                name: "Manager",
                email: "manager@example.com",
              },
              approvedAt: "2026-12-12T09:00:00.000Z",
              opening: {
                openedBy: {
                  id: "operator-1",
                  name: "Opening Operator",
                  email: "operator@example.com",
                },
                openedAt: "2026-12-12T03:15:00.000Z",
              },
            }) as never
          }
          isOpen={true}
          onClose={vi.fn()}
          onUpdated={vi.fn()}
        />
      );

      expect(screen.getByText("Opening Reconciliation")).toBeTruthy();
      expect(screen.getAllByText("Not recorded").length).toBeGreaterThan(0);
    });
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
