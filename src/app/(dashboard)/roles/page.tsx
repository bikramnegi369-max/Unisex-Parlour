import type { Metadata } from "next";
import RolesView from "@/features/roles/components/RolesView";

export const metadata: Metadata = {
  title: "Roles & Permissions | Unisex Parlour ERP",
  description:
    "Configure role-based access control (RBAC), manage roles, and assign module permissions.",
};

export default function RolesPage() {
  return <RolesView />;
}
