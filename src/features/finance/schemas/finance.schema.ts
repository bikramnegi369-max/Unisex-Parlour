import { z } from "zod";

export const dayClosureFormSchema = z.object({
  businessDate: z.string().min(1, "Business date is required"),
  physicalCounts: z.object({
    cash: z.coerce.number().min(0, "Cash count cannot be negative"),
    card: z.coerce.number().min(0, "Card slip count cannot be negative"),
    upi: z.coerce.number().min(0, "UPI settlement count cannot be negative"),
    other: z.coerce.number().min(0, "Other tender count cannot be negative").default(0),
  }),
  discrepancyReason: z.string().trim().optional(),
});

export const dayClosureApprovalSchema = z.object({
  managerNotes: z.string().trim().optional(),
});

export type DayClosureFormValues = z.infer<typeof dayClosureFormSchema>;
export type DayClosureApprovalValues = z.infer<typeof dayClosureApprovalSchema>;


import { parseRupeesInputToPaise } from "@/lib/formatters";

const rupeesStringSchema = (label: string, minPaise = 0) =>
  z
    .string()
    .trim()
    .min(1, `${label} is required`)
    .refine((val) => parseRupeesInputToPaise(val, { minPaise }) !== null, {
      message: `${label} must be a valid amount between ₹${(minPaise / 100).toFixed(2)} and ₹10,00,00,000.00`,
    });

export const cashRegisterInitSchema = z.object({
  businessDate: z.string().min(1, "Business date is required"),
  initialOpeningCash: rupeesStringSchema("Initial opening cash", 0),
  notes: z.string().trim().max(500).optional(),
});

export const cashRegisterOpenSchema = z.object({
  businessDate: z.string().min(1, "Business date is required"),
  physicalOpeningCash: rupeesStringSchema("Physical opening cash", 0),
  openingDiscrepancyReason: z.string().trim().max(500).optional(),
  managerOverrideReason: z.string().trim().max(500).optional(),
});

export const openingCorrectionSchema = z.object({
  correctionReason: z
    .string()
    .trim()
    .min(10, "Correction reason must be at least 10 characters")
    .max(500),
});

export const cashMovementSchema = z.object({
  type: z.enum(["transfer_to_safe", "bank_deposit", "owner_withdrawal"]),
  amount: rupeesStringSchema("Movement amount", 1),
  destination: z.string().trim().min(2, "Destination is required").max(200),
  reason: z.string().trim().min(5, "Reason must be at least 5 characters").max(500),
  referenceNumber: z.string().trim().max(100).optional(),
  receiverConfirmed: z.boolean().default(false),
  receiverName: z.string().trim().max(120).optional().default(""),
  receiverConfirmationNote: z.string().trim().max(300).optional().default(""),
}).superRefine((value, ctx) => {
  if (value.receiverConfirmed && value.receiverName.trim().length < 2) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["receiverName"],
      message: "Receiver name is required when confirmation is selected",
    });
  }
});

export const confirmCashMovementReceiverSchema = z.object({
  receiverName: z.string().trim().min(2, "Receiver name is required").max(120),
  confirmationNote: z.string().trim().max(300).optional().default(""),
  idempotencyKey: z.string().trim().min(1, "Idempotency key is required"),
});

export const cashRegisterCloseSchema = z.object({
  businessDate: z.string().min(1, "Business date is required"),
  physicalCash: rupeesStringSchema("Physical drawer cash", 0),
  physicalCard: rupeesStringSchema("Card settlement", 0),
  physicalUpi: rupeesStringSchema("UPI settlement", 0),
  physicalOther: rupeesStringSchema("Other tender", 0),
  discrepancyReason: z.string().trim().max(500).optional(),
});

export const reasonMin10Schema = z.object({
  reason: z
    .string()
    .trim()
    .min(10, "Reason must be at least 10 characters")
    .max(500),
});
