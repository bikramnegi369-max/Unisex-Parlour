import { describe, it, expect } from "vitest";
import { normalizeInvoice } from "../api/billing.api";

describe("Invoice branding normalization", () => {
  it("preserves sanitized branding from GET /billing/invoices/:id response", () => {
    const normalized = normalizeInvoice({
      invoice: {
        _id: "507f1f77bcf86cd799439011",
        invoiceNumber: "INV-001",
        organizationId: "org-1",
        branchId: "branch-1",
        customerId: "cust-1",
        appointmentId: "apt-1",
        status: "finalized",
        paymentStatus: "paid",
        payableAmount: 1000,
        amountPaid: 1000,
        amountDue: 0,
        lines: [],
      },
      payments: [],
      branding: {
        organization: {
          name: "Glamour Org",
          displayName: "Glamour Studio",
        },
        branch: {
          name: "Main Branch",
        },
      },
    });

    expect(normalized.branding?.organization?.displayName).toBe("Glamour Studio");
    expect(normalized.branding?.organization?.name).toBe("Glamour Org");
    expect(normalized.branding?.branch?.name).toBe("Main Branch");
  });
});
