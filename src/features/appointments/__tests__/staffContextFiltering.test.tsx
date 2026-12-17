// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CreateAppointmentDialog } from "../components/CreateAppointmentDialog";
import { AppointmentCalendarView } from "../components/AppointmentCalendarView";
import { AssignStaffDialog } from "../components/AssignStaffDialog";
import { StaffAttributionSelect } from "@/features/employees/components/StaffAttributionSelect";
import type { Employee } from "@/features/employees/types/employee.types";
import type { Appointment } from "../types/appointment.types";

const mixedStaffList: Employee[] = [
  {
    id: "emp_stylist",
    name: "Aarti Stylist",
    email: "aarti@salon.com",
    phone: "+919876543210",
    designation: "Senior Hair Stylist & Colorist",
    status: "active",
    staffCode: "STF-0001",
    organizationId: "org_1",
    branchId: "br_1",
    isDeleted: false,
    joiningDate: "2026-01-01",
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
  },
  {
    id: "emp_beautician",
    name: "Sunita Beautician",
    email: "sunita@salon.com",
    phone: "+919876543211",
    designation: "Skin Aesthetician & Laser Therapist",
    status: "active",
    staffCode: "STF-0002",
    organizationId: "org_1",
    branchId: "br_1",
    isDeleted: false,
    joiningDate: "2026-01-01",
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
  },
  {
    id: "emp_manager",
    name: "Jane Manager",
    email: "jane@salon.com",
    phone: "+919876543212",
    designation: "Salon Manager",
    status: "active",
    staffCode: "STF-0003",
    organizationId: "org_1",
    branchId: "br_1",
    isDeleted: false,
    joiningDate: "2026-01-01",
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
  },
  {
    id: "emp_receptionist",
    name: "Riya Front Desk",
    email: "riya@salon.com",
    phone: "+919876543213",
    designation: "Receptionist",
    status: "active",
    staffCode: "STF-0004",
    organizationId: "org_1",
    branchId: "br_1",
    isDeleted: false,
    joiningDate: "2026-01-01",
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
  },
  {
    id: "emp_working_mgr",
    name: "Vikram Creative Lead",
    email: "vikram@salon.com",
    phone: "+919876543214",
    designation: "Salon Manager",
    isServiceProvider: true, // Explicit override: working manager who cuts hair
    status: "active",
    staffCode: "STF-0005",
    organizationId: "org_1",
    branchId: "br_1",
    isDeleted: false,
    joiningDate: "2026-01-01",
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
  },
];

const useEmployeesSpy = vi.fn((...args: unknown[]) => {
  void args;
  return {
    data: { data: mixedStaffList },
    isLoading: false,
    isError: false,
  };
});

vi.mock("@/features/employees/hooks/useEmployees", () => ({
  useEmployees: (params: unknown) => useEmployeesSpy(params),
  useMultipleStaffServices: () => ({
    staffServicesMap: {
      emp_stylist: ["srv_1"],
      emp_beautician: ["srv_1"],
      emp_manager: ["srv_1"], // Even if auto-linked in legacy DB, manager must be excluded
      emp_receptionist: ["srv_1"],
      emp_working_mgr: ["srv_1"],
    },
    isLoading: false,
  }),
}));

vi.mock("@/features/employees/hooks/useEmployeeQueries", () => ({
  useEmployees: (params: unknown) => useEmployeesSpy(params),
}));

vi.mock("@/features/services/hooks/services/useServices", () => ({
  useServices: () => ({ data: { data: [] }, isLoading: false }),
}));

vi.mock("@/features/services/hooks/categories/useServiceCategories", () => ({
  useServiceCategories: () => ({ data: { data: [] }, isLoading: false }),
}));

vi.mock("@/hooks/useBranchContext", () => ({
  useBranchContext: () => ({
    currentBranchId: "br_1",
    currentBranch: { id: "br_1", name: "Main Branch", timezone: "Asia/Kolkata" },
    availableBranches: [{ id: "br_1", name: "Main Branch", isActive: true }],
    isAllBranchesSelected: false,
    getBranchQueryKey: (key: string, extra?: unknown[]) => [
      key,
      "br_1",
      ...(extra || []),
    ],
  }),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
    back: vi.fn(),
  }),
  usePathname: () => "/appointments",
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/features/auth/hooks/useAuth", () => ({
  useAuth: () => ({
    user: {
      id: "u_1",
      role: "admin",
      permissions: ["appointments.create", "employees.view"],
    },
    isAuthenticated: true,
  }),
}));

vi.mock("@/features/customers/components/CustomerSelector", () => ({
  CustomerSelector: () => <div data-testid="customer-selector" />,
}));

vi.mock("@/features/settings/hooks/useSettings", () => ({
  useBranchSettings: () => ({ data: null }),
  useEffectiveSettings: () => ({ data: null }),
}));

vi.mock("../hooks/useStaffAvailability", () => ({
  useStaffAvailability: () => ({ data: null }),
  useCalendarStaffAvailability: () => ({
    data: {
      lanes: [
        { id: "emp_stylist", name: "Aarti Stylist", designation: "Senior Hair Stylist & Colorist" },
        { id: "emp_manager", name: "Jane Manager", designation: "Salon Manager" },
        { id: "emp_working_mgr", name: "Vikram Creative Lead", designation: "Salon Manager", isServiceProvider: true },
      ],
    },
    isLoading: false,
    isError: false,
  }),
}));

let queryClient: QueryClient;

beforeEach(() => {
  cleanup();
  vi.clearAllMocks();
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
});

afterEach(() => {
  cleanup();
});

function renderWithClient(ui: React.ReactElement) {
  return render(
    <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>,
  );
}

describe("Context-based Staff Filtering", () => {
  it('excludes managers and receptionists in CreateAppointmentDialog ("4. Assign Stylist / Staff") and requests appointment_booking context', () => {
    renderWithClient(
      <CreateAppointmentDialog
        isOpen={true}
        onClose={vi.fn()}
        onSubmit={vi.fn()}
        isLoading={false}
      />,
    );

    expect(useEmployeesSpy).toHaveBeenCalledWith(
      expect.objectContaining({ context: "appointment_booking" }),
    );

    expect(
      screen.getByText("Aarti Stylist (Senior Hair Stylist & Colorist)"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Sunita Beautician (Skin Aesthetician & Laser Therapist)"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Vikram Creative Lead (Salon Manager)"),
    ).toBeInTheDocument();

    expect(screen.queryByText(/Jane Manager/)).toBeNull();
    expect(screen.queryByText(/Riya Front Desk/)).toBeNull();
  });

  it("excludes managers from AppointmentCalendarView lanes and requests appointment_calendar context", () => {
    renderWithClient(
      <AppointmentCalendarView
        appointments={[]}
        isLoading={false}
        selectedDate={new Date("2026-08-10T00:00:00")}
        viewMode="day"
        onViewModeChange={vi.fn()}
        onSelectDate={vi.fn()}
        onSelectAppointment={vi.fn()}
        isAllBranches={false}
      />,
    );

    expect(useEmployeesSpy).toHaveBeenCalledWith(
      expect.objectContaining({ context: "appointment_calendar" }),
    );

    expect(screen.getByTestId("lane-emp_stylist")).toBeInTheDocument();
    expect(screen.getByTestId("lane-emp_working_mgr")).toBeInTheDocument();
    expect(screen.queryByTestId("lane-emp_manager")).toBeNull();
  });

  it("excludes managers and receptionists in AssignStaffDialog", () => {
    const appt: Appointment = {
      id: "appt_1",
      organizationId: "org_1",
      branchId: "br_1",
      customerId: "cust_1",
      serviceIds: ["srv_1"],
      services: [{ serviceId: "srv_1", name: "Haircut", duration: 30, price: 500 }],
      staffId: null,
      bookingType: "advance",
      status: "scheduled",
      date: "2026-08-10",
      startTime: "10:00",
      createdAt: "2026-08-10T00:00:00Z",
      updatedAt: "2026-08-10T00:00:00Z",
    };

    renderWithClient(
      <AssignStaffDialog
        appointment={appt}
        isOpen={true}
        onClose={vi.fn()}
        onSubmit={vi.fn()}
        isLoading={false}
      />,
    );

    expect(useEmployeesSpy).toHaveBeenCalledWith(
      expect.objectContaining({ context: "appointment_booking" }),
    );
    expect(screen.getByText(/Aarti Stylist/)).toBeInTheDocument();
    expect(screen.queryByText(/Jane Manager/)).toBeNull();
    expect(screen.queryByText(/Riya Front Desk/)).toBeNull();
  });

  it("filters StaffAttributionSelect for service_execution while keeping all staff for sales_attribution", () => {
    const { rerender } = renderWithClient(
      <StaffAttributionSelect
        branchId="br_1"
        label="Performed by"
        context="service_execution"
        value={null}
        onChange={vi.fn()}
      />,
    );

    expect(screen.getByText(/Aarti Stylist/)).toBeInTheDocument();
    expect(screen.queryByText(/Jane Manager/)).toBeNull();
    expect(screen.queryByText(/Riya Front Desk/)).toBeNull();

    rerender(
      <QueryClientProvider client={queryClient}>
        <StaffAttributionSelect
          branchId="br_1"
          label="Sold by"
          context="sales_attribution"
          value={null}
          onChange={vi.fn()}
        />
      </QueryClientProvider>,
    );

    expect(screen.getByText(/Aarti Stylist/)).toBeInTheDocument();
    expect(screen.getByText(/Jane Manager/)).toBeInTheDocument();
    expect(screen.getByText(/Riya Front Desk/)).toBeInTheDocument();
  });
});
