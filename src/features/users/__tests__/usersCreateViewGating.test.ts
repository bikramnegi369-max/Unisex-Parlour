import { describe, it, expect } from "vitest";
import { routePermissions } from "@/lib/permissions/routePermissions";
import { hasAnyPermission, hasPermission } from "@/lib/permissions";

describe("Users (/users) create-only and view-only permission contract", () => {
  it("allows both users.view-only and users.create-only users to enter /users", () => {
    const required = routePermissions["/users"];
    expect(required).toEqual(["users.view", "users.create"]);

    const viewOnly = { id: "u1", permissions: ["users.view"] };
    const createOnly = { id: "u2", permissions: ["users.create"] };
    const neither = { id: "u3", permissions: ["roles.view"] };

    expect(hasAnyPermission(viewOnly as never, [...required])).toBe(true);
    expect(hasAnyPermission(createOnly as never, [...required])).toBe(true);
    expect(hasAnyPermission(neither as never, [...required])).toBe(false);
  });

  it("gates GET /users on users.view and assignable-roles on users.create or users.update", () => {
    const createOnly = { id: "u2", permissions: ["users.create"] };
    const viewOnly = { id: "u1", permissions: ["users.view"] };

    expect(hasPermission(createOnly as never, "users.view")).toBe(false);
    expect(hasAnyPermission(createOnly as never, ["users.create", "users.update"])).toBe(true);

    expect(hasPermission(viewOnly as never, "users.view")).toBe(true);
    expect(hasAnyPermission(viewOnly as never, ["users.create", "users.update"])).toBe(false);
  });
});
