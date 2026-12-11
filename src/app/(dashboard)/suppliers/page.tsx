import { redirect } from "next/navigation";

export default function SuppliersPage() {
  redirect("/procurement?tab=suppliers");
}
