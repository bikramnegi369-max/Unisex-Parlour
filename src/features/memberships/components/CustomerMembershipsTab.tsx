"use client";

import React, { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useDebounce } from "@/hooks/useDebounce";
import {
  useCustomerMemberships,
  useCancelBeneficiaryMembership,
} from "../hooks/useMemberships";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button, buttonVariants } from "@/components/ui/button";
import { Pagination } from "@/components/ui/pagination";
import { SyncButton } from "@/components/ui/sync-button";
import {
  Search,
  CheckCircle,
  Clock,
  XCircle,
  ShoppingCart,
  Ban,
  Users,
  Eye,
  FileText,
  Receipt,
} from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { useBranchContext } from "@/hooks/useBranchContext";
import { useCreateInvoice } from "@/features/billing/hooks/useBillingMutations";
import { hasPermission } from "@/lib/permissions";
import { ManageMembershipBeneficiariesDialog } from "./ManageMembershipBeneficiariesDialog";
import { CustomerMembershipDetailsModal } from "./CustomerMembershipDetailsModal";
import { CancelMembershipDialog } from "./CancelMembershipDialog";
import type {
  CustomerMembership,
  CustomerMembershipStatus,
} from "../types/membership.types";

interface CustomerMembershipsTabProps {
  onSell?: () => void;
  canSell?: boolean;
}

export function CustomerMembershipsTab({
  onSell,
  canSell = true,
}: CustomerMembershipsTabProps) {
  const router = useRouter();
  const { user } = useAuth();
  const { currentBranchId, isAllBranchesSelected } = useBranchContext();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [selectedManageMembershipId, setSelectedManageMembershipId] = useState<
    string | null
  >(null);
  const [selectedDetailsMembership, setSelectedDetailsMembership] =
    useState<CustomerMembership | null>(null);
  const [membershipToCancel, setMembershipToCancel] =
    useState<CustomerMembership | null>(null);

  const debouncedSearch = useDebounce(search, 300);

  const { data, isLoading, isFetching, refetch } = useCustomerMemberships({
    search: debouncedSearch.trim() || undefined,
    status: (statusFilter || undefined) as CustomerMembershipStatus | undefined,
    page,
    limit,
  });

  const cancelMutation = useCancelBeneficiaryMembership();
  const createInvoiceMutation = useCreateInvoice();
  const canGenerateInvoice =
    canSell && hasPermission(user, "billing.checkout");
  const canViewInvoice = hasPermission(user, "billing.view");

  const handleGenerateInvoice = async (membership: CustomerMembership) => {
    if (!currentBranchId || isAllBranchesSelected) {
      toast.error("Please select a specific branch before generating an invoice");
      return;
    }

    const payerReference = membership.payerCustomerId || membership.customerId;
    const payerId =
      typeof payerReference === "object" && payerReference !== null
        ? payerReference.id || payerReference._id || ""
        : String(payerReference || "");

    try {
      const invoice = await createInvoiceMutation.mutateAsync({
        branchId: currentBranchId,
        customerId: payerId,
        membershipLines: [
          {
            customerMembershipId: membership.id,
            billBeneficiarySeparately: true,
          },
        ],
      });
      toast.success(`Separate draft invoice #${invoice.invoiceNumber} created!`);
      router.push(`/billing/${invoice.id}`);
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "Failed to create invoice",
      );
    }
  };

  const handleConfirmCancel = async (reason: string) => {
    if (!membershipToCancel) return;
    const beneficiaryName = membershipToCancel.customer?.name || "Customer";

    try {
      await cancelMutation.mutateAsync({ id: membershipToCancel.id, reason });
      toast.success(`Membership for ${beneficiaryName} has been cancelled.`);
      setMembershipToCancel(null);
    } catch (err: unknown) {
      const errorMsg =
        err instanceof Error
          ? err.message
          : (err as { response?: { data?: { message?: string } } })?.response
              ?.data?.message || "Failed to cancel membership.";
      toast.error(errorMsg);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "active":
        const searchParams = useSearchParams();
  const membershipIdParam = searchParams.get("membershipId");

  useEffect(() => {
    if (!membershipIdParam || !data?.data?.length) return;
    const found = data.data.find(
      (m: CustomerMembership) =>
        m.id === membershipIdParam ||
        (m as { _id?: string })._id === membershipIdParam,
    );
    if (found) {
      setSelectedDetailsMembership(found);
    }
  }, [membershipIdParam, data?.data]);

  return (
          <Badge className="bg-emerald-500/15 text-emerald-600 border-emerald-500/20 font-medium">
            <CheckCircle className="w-3 h-3 mr-1" /> Active
          </Badge>
        );
      case "pending_payment":
        const searchParams = useSearchParams();
  const membershipIdParam = searchParams.get("membershipId");

  useEffect(() => {
    if (!membershipIdParam || !data?.data?.length) return;
    const found = data.data.find(
      (m: CustomerMembership) =>
        m.id === membershipIdParam ||
        (m as { _id?: string })._id === membershipIdParam,
    );
    if (found) {
      setSelectedDetailsMembership(found);
    }
  }, [membershipIdParam, data?.data]);

  return (
          <Badge
            variant="outline"
            className="text-amber-600 border-amber-500/20 font-medium"
          >
            <Clock className="w-3 h-3 mr-1" /> Pending
          </Badge>
        );
      case "expired":
        const searchParams = useSearchParams();
  const membershipIdParam = searchParams.get("membershipId");

  useEffect(() => {
    if (!membershipIdParam || !data?.data?.length) return;
    const found = data.data.find(
      (m: CustomerMembership) =>
        m.id === membershipIdParam ||
        (m as { _id?: string })._id === membershipIdParam,
    );
    if (found) {
      setSelectedDetailsMembership(found);
    }
  }, [membershipIdParam, data?.data]);

  return (
          <Badge variant="secondary" className="text-muted-foreground">
            <Clock className="w-3 h-3 mr-1" /> Expired
          </Badge>
        );
      case "cancelled":
        const searchParams = useSearchParams();
  const membershipIdParam = searchParams.get("membershipId");

  useEffect(() => {
    if (!membershipIdParam || !data?.data?.length) return;
    const found = data.data.find(
      (m: CustomerMembership) =>
        m.id === membershipIdParam ||
        (m as { _id?: string })._id === membershipIdParam,
    );
    if (found) {
      setSelectedDetailsMembership(found);
    }
  }, [membershipIdParam, data?.data]);

  return (
          <Badge variant="destructive">
            <XCircle className="w-3 h-3 mr-1" /> Cancelled
          </Badge>
        );
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const searchParams = useSearchParams();
  const membershipIdParam = searchParams.get("membershipId");

  useEffect(() => {
    if (!membershipIdParam || !data?.data?.length) return;
    const found = data.data.find(
      (m: CustomerMembership) =>
        m.id === membershipIdParam ||
        (m as { _id?: string })._id === membershipIdParam,
    );
    if (found) {
      setSelectedDetailsMembership(found);
    }
  }, [membershipIdParam, data?.data]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-3 justify-between items-start sm:items-center">
        <div className="relative w-full sm:w-80">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search membership code, customer or plan..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="pl-9"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
          <div className="flex gap-1.5 overflow-x-auto pb-1 sm:pb-0">
            {["", "active", "pending_payment", "expired", "cancelled"].map(
              (st) => (
                <Button
                  key={st}
                  size="sm"
                  variant={statusFilter === st ? "default" : "outline"}
                  onClick={() => {
                    setStatusFilter(st);
                    setPage(1);
                  }}
                  className="capitalize text-xs h-8"
                >
                  {st === "" ? "All" : st.replace("_", " ")}
                </Button>
              ),
            )}
          </div>

          <SyncButton
            isSyncing={isFetching}
            onSync={() => refetch()}
            label="Refresh"
          />

          {canSell && onSell && (
            <Button onClick={onSell} className="gap-1.5 text-xs h-8 shadow-sm">
              <ShoppingCart className="w-3.5 h-3.5" /> Sell Membership
            </Button>
          )}
        </div>
      </div>

      <div className="border rounded-md bg-background shadow-sm overflow-hidden">
        <Table className="min-w-max">
          <TableHeader>
            <TableRow>
              <TableHead>Membership Code</TableHead>
              <TableHead>Plan & Tier</TableHead>
              <TableHead>Beneficiary Customer</TableHead>
              <TableHead>Payer / Purchaser</TableHead>
              <TableHead>Validity</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell
                  colSpan={7}
                  className="text-center py-10 text-muted-foreground"
                >
                  Loading customer memberships...
                </TableCell>
              </TableRow>
            ) : !data?.data || data.data.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={7}
                  className="text-center py-12 text-muted-foreground"
                >
                  No memberships found matching your search or filters.
                </TableCell>
              </TableRow>
            ) : (
              data.data.map((m: CustomerMembership) => {
                const payerId =
                  typeof m.payerCustomerId === "object" &&
                  m.payerCustomerId !== null
                    ? (m.payerCustomerId as { _id?: string; id?: string })._id ||
                      (m.payerCustomerId as { _id?: string; id?: string }).id
                    : m.payerCustomerId;

                const nonPrimaryBeneficiaries = (m.members || []).filter(
                  (mem) => {
                    const memId =
                      typeof mem.customerId === "object" &&
                      mem.customerId !== null
                        ? mem.customerId._id
                        : mem.customerId;
                    return !mem.isPrimary && memId !== payerId;
                  },
                );

                const primaryCustomerId =
                  typeof m.customerId === "object" && m.customerId !== null
                    ? (m.customerId as { _id?: string; id?: string })._id ||
                      (m.customerId as { _id?: string; id?: string }).id
                    : m.customerId;

                const isSelf =
                  nonPrimaryBeneficiaries.length === 0 &&
                  payerId === primaryCustomerId;

                const firstBen = nonPrimaryBeneficiaries[0];
                const firstBenObj =
                  firstBen &&
                  typeof firstBen.customerId === "object" &&
                  firstBen.customerId !== null
                    ? firstBen.customerId
                    : null;

                const benName = isSelf
                  ? null
                  : firstBen
                    ? firstBenObj?.name || "Beneficiary"
                    : m.customer?.name || "Customer";
                const benPhone = isSelf
                  ? null
                  : firstBen
                    ? firstBenObj?.phone
                    : m.customer?.phone;

                const canCancel =
                  m.status === "active" || m.status === "pending_payment";
                const invoiceId =
                  typeof m.invoiceId === "object" && m.invoiceId !== null
                    ? m.invoiceId.id || m.invoiceId._id
                    : m.invoiceId;

                const searchParams = useSearchParams();
  const membershipIdParam = searchParams.get("membershipId");

  useEffect(() => {
    if (!membershipIdParam || !data?.data?.length) return;
    const found = data.data.find(
      (m: CustomerMembership) =>
        m.id === membershipIdParam ||
        (m as { _id?: string })._id === membershipIdParam,
    );
    if (found) {
      setSelectedDetailsMembership(found);
    }
  }, [membershipIdParam, data?.data]);

  return (
                  <TableRow key={m.id}>
                    <TableCell className="font-mono font-medium text-xs whitespace-nowrap">
                      {m.membershipCode}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <div className="font-medium text-sm">
                        {m.planSnapshot?.name}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {m.planSnapshot?.tier} Tier
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {benName ? (
                        <>
                          <div className="font-medium text-sm flex items-center gap-1.5">
                            <span>{benName}</span>
                            {nonPrimaryBeneficiaries.length > 1 && (
                              <Badge variant="outline" className="text-[10px] px-1 py-0 h-4">
                                +{nonPrimaryBeneficiaries.length - 1} more
                              </Badge>
                            )}
                          </div>
                          {benPhone && (
                            <div className="text-xs text-muted-foreground">
                              {benPhone}
                            </div>
                          )}
                        </>
                      ) : (
                        <span className="text-xs text-muted-foreground italic">
                          —
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <div className="font-medium text-sm">
                        {m.payer?.name || m.customer?.name || "Customer"}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {isSelf
                          ? "Self Purchased"
                          : "Gifted / Assigned by Payer"}
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <div className="text-xs">
                        {m.startDate
                          ? format(new Date(m.startDate), "MMM d, yyyy")
                          : "-"}{" "}
                        to{" "}
                        {m.endDate
                          ? format(new Date(m.endDate), "MMM d, yyyy")
                          : "-"}
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {getStatusBadge(m.status)}
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          size="icon-sm"
                          variant="outline"
                          aria-label="View Details"
                          title="View Details"
                          onClick={() => setSelectedDetailsMembership(m)}
                          className="cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5 text-muted-foreground" />
                        </Button>
                        {!["cancelled", "expired"].includes(m.status) &&
                          (m.planSnapshot?.maxBeneficiaries ?? 1) > 1 && (
                          <Button
                            size="icon-sm"
                            variant="outline"
                            aria-label="Manage Members"
                            title="Manage Members"
                            onClick={() => setSelectedManageMembershipId(m.id)}
                            className="cursor-pointer"
                          >
                            <Users className="w-3.5 h-3.5 text-primary" />
                          </Button>
                        )}
                        {canViewInvoice && invoiceId && (
                          <Link
                            href={`/billing/${invoiceId}`}
                            aria-label="View Invoice"
                            title="View Invoice"
                            className={buttonVariants({
                              variant: "outline",
                              size: "icon-sm",
                              className: "cursor-pointer",
                            })}
                          >
                            <FileText className="w-3.5 h-3.5 text-primary" />
                          </Link>
                        )}
                        {canGenerateInvoice &&
                          m.status === "pending_payment" &&
                          !invoiceId && (
                            <Button
                              size="icon-sm"
                              variant="outline"
                              aria-label="Generate Invoice"
                              title="Generate Invoice"
                              disabled={createInvoiceMutation.isPending}
                              onClick={() => handleGenerateInvoice(m)}
                              className="cursor-pointer"
                            >
                              <Receipt className="w-3.5 h-3.5 text-emerald-600" />
                            </Button>
                          )}
                        {canCancel && (
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            aria-label="Cancel Membership"
                            title="Cancel Membership"
                            onClick={() => setMembershipToCancel(m)}
                            className="text-destructive hover:bg-destructive/10 hover:text-destructive cursor-pointer"
                          >
                            <Ban className="w-3.5 h-3.5" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      {data && data.total > 0 && (
        <Pagination
          currentPage={page}
          totalPages={data.totalPages || 1}
          totalItems={data.total}
          onPageChange={setPage}
          pageSize={limit}
          onPageSizeChange={(newLimit) => {
            setLimit(newLimit);
            setPage(1);
          }}
          itemLabel="memberships"
        />
      )}

      {/* Complete Customer Membership Details Modal */}
      {selectedDetailsMembership && (
        <CustomerMembershipDetailsModal
          isOpen={Boolean(selectedDetailsMembership)}
          onClose={() => setSelectedDetailsMembership(null)}
          membership={selectedDetailsMembership}
        />
      )}

      {/* Beneficiary Management Dialog */}
      {selectedManageMembershipId && (
        <ManageMembershipBeneficiariesDialog
          isOpen={Boolean(selectedManageMembershipId)}
          onClose={() => setSelectedManageMembershipId(null)}
          membershipId={selectedManageMembershipId}
        />
      )}

      {/* Cancel Membership Dialog */}
      <CancelMembershipDialog
        isOpen={Boolean(membershipToCancel)}
        onClose={() => setMembershipToCancel(null)}
        onConfirm={handleConfirmCancel}
        isLoading={cancelMutation.isPending}
        membership={membershipToCancel}
      />
    </div>
  );
}
