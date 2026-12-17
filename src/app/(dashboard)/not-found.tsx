import { NotFoundView } from "@/components/errors/NotFoundView";

export default function DashboardNotFound() {
  return (
    <NotFoundView
      variant="shell"
      title="Module or record not found"
      description="The requested workspace page or entity record could not be found or is no longer available."
    />
  );
}
