import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  render,
  screen,
  fireEvent,
  cleanup,
  waitFor,
} from "@testing-library/react";
import * as matchers from "@testing-library/jest-dom/matchers";

expect.extend(matchers);

import { SubscriptionVerificationModal } from "../components/SubscriptionVerificationModal";
import type { Appointment } from "../types/appointment.types";

const mockRequestOtpMutateAsync = vi.fn();
const mockCompleteMutateAsync = vi.fn();
let currentPermissions: string[] = [];
let currentRole = "receptionist";

vi.mock("../hooks/useAppointments", () => ({
  useRequestConsumptionOtp: () => ({
    mutateAsync: mockRequestOtpMutateAsync,
    isPending: false,
  }),
  useCompleteWithSubscription: () => ({
    mutateAsync: mockCompleteMutateAsync,
    isPending: false,
  }),
}));

vi.mock("@/features/auth/hooks/useAuth", () => ({
  useAuth: () => ({
    user: {
      id: "u_staff_1",
      role: currentRole,
      permissions: currentPermissions,
    },
  }),
}));

const mockAppointment: Appointment = {
  id: "appt_override_1",
  appointmentCode: "APP-001024",
  organizationId: "org_1",
  branchId: "br_1",
  customerId: "cust_1",
  customer: { id: "cust_1", name: "Neha Sharma", phone: "9876543210" },
  serviceIds: ["srv_1"],
  services: [
    {
      serviceId: "srv_1",
      name: "Hair Spa",
      duration: 45,
      price: 0,
      appliedSubscriptionId: "sub_1",
      isRedeemedViaSubscription: false,
    },
  ],
  staffId: "emp_1",
  staff: { id: "emp_1", name: "Riya" },
  bookingType: "walk_in",
  status: "in_progress",
  date: "2026-12-17",
  startTime: "15:00",
  endTime: "15:45",
  createdAt: "2026-12-17T14:30:00.000Z",
  updatedAt: "2026-12-17T14:30:00.000Z",
};

describe("Appointment SubscriptionVerificationModal — Manual Override UI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    currentRole = "receptionist";
    currentPermissions = [];
  });

  afterEach(() => {
    cleanup();
  });

  it("hides manual override completely for a manager without subscriptions.otp_manual_override", () => {
    currentRole = "manager";
    currentPermissions = ["appointments.update_status", "subscriptions.redeem"];

    render(
      <SubscriptionVerificationModal
        appointment={mockAppointment}
        isOpen={true}
        onClose={vi.fn()}
        onSuccess={vi.fn()}
      />,
    );

    expect(screen.getByText("Send verification code")).toBeInTheDocument();
    expect(screen.queryByText(/Manual OTP override/i)).not.toBeInTheDocument();
  });

  it("allows an authorized receptionist to switch to manual override, enforces operational_exception text length, and submits manualOverride payload", async () => {
    currentRole = "receptionist";
    currentPermissions = [
      "appointments.update_status",
      "subscriptions.redeem",
      "subscriptions.otp_manual_override",
    ];
    mockCompleteMutateAsync.mockResolvedValueOnce({ ...mockAppointment, status: "completed" });
    const onSuccess = vi.fn();
    const onClose = vi.fn();

    render(
      <SubscriptionVerificationModal
        appointment={mockAppointment}
        isOpen={true}
        onClose={onClose}
        onSuccess={onSuccess}
      />,
    );

    fireEvent.click(screen.getByText("Manual OTP override"));

    expect(screen.getByText("subscriptions.otp_manual_override")).toBeInTheDocument();
    const select = screen.getByLabelText("Override Reason");
    fireEvent.change(select, { target: { value: "operational_exception" } });

    const submitBtn = screen.getByRole("button", { name: "Override & Complete" });
    expect(submitBtn).toBeDisabled();

    const textarea = screen.getByLabelText(/Explanation/i);
    fireEvent.change(textarea, {
      target: { value: "Customer phone battery died at desk" },
    });
    expect(submitBtn).toBeEnabled();

    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(mockCompleteMutateAsync).toHaveBeenCalledWith({
        id: "appt_override_1",
        payload: {
          branchId: "br_1",
          manualOverride: {
            reasonCode: "operational_exception",
            reasonText: "Customer phone battery died at desk",
          },
        },
      });
    });

    expect(onSuccess).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it("pre-selects sms_delivery_failed when SMS send fails and staff switches to manual override", async () => {
    currentRole = "receptionist";
    currentPermissions = [
      "appointments.update_status",
      "subscriptions.redeem",
      "subscriptions.otp_manual_override",
    ];
    mockRequestOtpMutateAsync.mockRejectedValueOnce({
      response: {
        status: 500,
        data: { message: "Failed to dispatch OTP SMS." },
      },
    });
    mockCompleteMutateAsync.mockResolvedValueOnce({ ...mockAppointment, status: "completed" });

    render(
      <SubscriptionVerificationModal
        appointment={mockAppointment}
        isOpen={true}
        onClose={vi.fn()}
        onSuccess={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByText("Send verification code"));

    await waitFor(() => {
      expect(screen.getByText(/SMS dispatch failed/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("Manual OTP override"));
    const select = screen.getByLabelText("Override Reason") as HTMLSelectElement;
    expect(select.value).toBe("sms_delivery_failed");
  });
});
