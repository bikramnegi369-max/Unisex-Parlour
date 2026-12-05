import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Sign In | Unisex Parlour ERP",
  description: "Sign in to your Unisex Parlour ERP workspace",
};

export default function LoginLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
