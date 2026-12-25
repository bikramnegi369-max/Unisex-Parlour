import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import React from "react";
import { EmployeeRosterTab } from "../components/EmployeeRosterTab";
import type { StaffRosterResponse } from "../api/employees.api";

const mockUpdateMutateAsync = vi.fn();
const mockResetMutateAsync = vi.fn();
const mockToastError = vi.fn();
const mockToastSuccess = vi.fn();

let mockRosterResponse: StaffRosterResponse;
let mockBranches: Array<{
  isActive: boolean;
  isPrimary: boolean;
  branchId: { _id: string; name: string };
}>;

vi.mock("sonner", () => ({
  toast: {
    error: (...args: unknown[]) => mockToastError(...args),
    success: (...args: unknown[]) => mockToastSuccess(...args),
  },
}));

vi.mock("@/features/auth/hooks/useAuth", () => ({
  useAuth: () => ({
    user: { id: "u1", permissions: ["employees.view", "employees.update"] },
    isAuthenticated: true,
  }),
}));

vi.mock("../hooks/useEmployees", () => ({
  useStaffBranches: () => ({ data: mockBranches }),
  useStaffRoster: () => ({
    data: mockRosterResponse,
    isLoading: false,
  }),
  useUpdateStaffRoster: () => ({
    mutateAsync: (...args: unknown[]) => mockUpdateMutateAsync(...args),
    isPending: false,
  }),
  useResetStaffRoster: () => ({
    mutateAsync: (...args: unknown[]) => mockResetMutateAsync(...args),
    isPending: false,
  }),
}));

const BRANCH_DEFAULT_SCHEDULE = [
  { dayOfWeek: 0, isWorkingDay: false, shifts: [] },
  {
    dayOfWeek: 1,
    isWorkingDay: true,
    shifts: [{ startTime: "10:30", endTime: "19:30" }],
  },
  { dayOfWeek: 2, isWorkingDay: false, shifts: [] },
  {
    dayOfWeek: 3,
    isWorkingDay: true,
    shifts: [{ startTime: "10:30", endTime: "19:30" }],
  },
  {
    dayOfWeek: 4,
    isWorkingDay: true,
    shifts: [{ startTime: "10:30", endTime: "19:30" }],
  },
  {
    dayOfWeek: 5,
    isWorkingDay: true,
    shifts: [{ startTime: "10:30", endTime: "19:30" }],
  },
  {
    dayOfWeek: 6,
    isWorkingDay: true,
    shifts: [{ startTime: "10:30", endTime: "19:30" }],
  },
];

describe("EmployeeRosterTab", () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mockBranches = [
      {
        isActive: true,
        isPrimary: true,
        branchId: { _id: "b1", name: "Main Branch" },
      },
      {
        isActive: true,
        isPrimary: false,
        branchId: { _id: "b2", name: "Second Branch" },
      },
    ];
    mockRosterResponse = {
      roster: null,
      isCustomRoster: false,
      source: "branch_hours",
      branchHoursConfigured: true,
      effectiveWeeklySchedule: BRANCH_DEFAULT_SCHEDULE,
      branchDefaultSchedule: BRANCH_DEFAULT_SCHEDULE,
    };
    mockUpdateMutateAsync.mockResolvedValue({ _id: "r1" });
    mockResetMutateAsync.mockResolvedValue(mockRosterResponse);
  });

  it("renders inherited branch hours from settings instead of hardcoded 09:00-20:00", () => {
    render(<EmployeeRosterTab employeeId="s1" />);

    expect(
      screen.getByText("Inherited from Branch Hours"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Live preview from Branch Settings/i),
    ).toBeInTheDocument();

    const startInputs = screen.getAllByDisplayValue("10:30");
    const endInputs = screen.getAllByDisplayValue("19:30");
    expect(startInputs.length).toBe(5);
    expect(endInputs.length).toBe(5);
    expect(screen.queryByDisplayValue("09:00")).not.toBeInTheDocument();
    expect(screen.queryByDisplayValue("20:00")).not.toBeInTheDocument();
  });

  it("shows warning banner when neither custom roster nor branch hours are configured", () => {
    mockRosterResponse = {
      roster: null,
      isCustomRoster: false,
      source: "unconfigured",
      branchHoursConfigured: false,
      effectiveWeeklySchedule: [],
      branchDefaultSchedule: null,
    };

    render(<EmployeeRosterTab employeeId="s1" />);

    expect(screen.getByText("Branch Hours Not Set")).toBeInTheDocument();
    expect(
      screen.getByText(/Neither a custom roster nor branch operating hours/i),
    ).toBeInTheDocument();
  });

  it("omits weeklySchedule when adding only date overrides while inheriting branch hours", async () => {
    render(<EmployeeRosterTab employeeId="s1" />);

    const dateInput = document.querySelector('input[type="date"]') as HTMLInputElement;
    fireEvent.change(dateInput, { target: { value: "2026-12-25" } });
    fireEvent.click(screen.getByRole("button", { name: /Add Override/i }));

    fireEvent.click(
      screen.getByRole("button", { name: /Save Roster Changes/i }),
    );

    await waitFor(() => {
      expect(mockUpdateMutateAsync).toHaveBeenCalledTimes(1);
    });

    const callArg = mockUpdateMutateAsync.mock.calls[0][0];
    expect(callArg.payload.branchId).toBe("b1");
    expect(callArg.payload.weeklySchedule).toBeUndefined();
    expect(callArg.payload.overrides).toEqual([
      {
        date: "2026-12-25",
        isWorkingDay: false,
        reason: "",
        shifts: [],
      },
    ]);
  });

  it("persists weeklySchedule when user modifies a weekly shift and validates overlapping/invalid times", async () => {
    render(<EmployeeRosterTab employeeId="s1" />);

    const startInputs = screen.getAllByDisplayValue("10:30");
    // Set invalid startTime > endTime
    fireEvent.change(startInputs[0], { target: { value: "21:00" } });

    expect(
      screen.getByRole("button", { name: /Save Custom Roster/i }),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /Save Custom Roster/i }),
    );

    expect(mockUpdateMutateAsync).not.toHaveBeenCalled();
    expect(mockToastError).toHaveBeenCalled();

    // Fix to valid custom time
    fireEvent.change(startInputs[0], { target: { value: "11:00" } });
    fireEvent.click(
      screen.getByRole("button", { name: /Save Custom Roster/i }),
    );

    await waitFor(() => {
      expect(mockUpdateMutateAsync).toHaveBeenCalledTimes(1);
    });
    expect(mockUpdateMutateAsync.mock.calls[0][0].payload.weeklySchedule).toBeDefined();
  });

  it("supports resetting a custom roster back to branch hours with inline confirmation", async () => {
    mockRosterResponse = {
      roster: {
        _id: "r1",
        organizationId: "o1",
        branchId: "b1",
        staffId: "s1",
        weeklySchedule: [
          {
            dayOfWeek: 1,
            isWorkingDay: true,
            shifts: [{ startTime: "12:00", endTime: "20:00" }],
          },
        ],
        overrides: [],
        updatedAt: "2026-12-24T10:00:00.000Z",
      },
      isCustomRoster: true,
      source: "custom_roster",
      branchHoursConfigured: true,
      effectiveWeeklySchedule: BRANCH_DEFAULT_SCHEDULE.map((d) =>
        d.dayOfWeek === 1
          ? {
              dayOfWeek: 1,
              isWorkingDay: true,
              shifts: [{ startTime: "12:00", endTime: "20:00" }],
            }
          : d,
      ),
      branchDefaultSchedule: BRANCH_DEFAULT_SCHEDULE,
    };

    render(<EmployeeRosterTab employeeId="s1" />);

    expect(screen.getByText("Custom Roster Configured")).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: /Reset to Branch Hours/i }),
    );
    expect(mockResetMutateAsync).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /Confirm Reset/i }));
    await waitFor(() => {
      expect(mockResetMutateAsync).toHaveBeenCalledWith({
        staffId: "s1",
        branchId: "b1",
      });
    });
  });
});
