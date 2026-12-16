import { describe, it, expect } from "vitest";
import { routePermissions } from "@/lib/permissions/routePermissions";
import { hasPermission } from "@/lib/permissions";

describe("Settings route & endpoint permission contract", () => {
  it("requires settings.view to enter /settings and does not grant route access for organizations.view alone", () => {
    const required = routePermissions["/settings"];
    expect(required).toBe("settings.view");

    const settingsUser = { id: "u1", permissions: ["settings.view"] };
    const orgOnlyUser = { id: "u2", permissions: ["organizations.view"] };
    const emptyUser = { id: "u3", permissions: [] };

    expect(hasPermission(settingsUser as never, required)).toBe(true);
    expect(hasPermission(orgOnlyUser as never, required)).toBe(false);
    expect(hasPermission(emptyUser as never, required)).toBe(false);
  });
});
