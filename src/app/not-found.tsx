import type { Metadata } from "next";
import { NotFoundView } from "@/components/errors/NotFoundView";

export const metadata: Metadata = {
  title: "404 - Page Not Found | Unisex Parlour ERP",
  description: "The requested page could not be found.",
};

export default function GlobalNotFound() {
  return <NotFoundView variant="full" />;
}
