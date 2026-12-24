"use client";

import React, { useState, useMemo, useRef, useEffect } from "react";
import {
  useForm,
  useWatch,
  Controller,
  useFieldArray,
  type Resolver,
} from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { format, addMonths } from "date-fns";
import {
  Plus,
  Trash2,
  Building2,
  AlertCircle,
  Loader2,
  Sparkles,
  Calendar,
  Layers,
  ShieldCheck,
  TrendingUp,
  Check,
  Search,
  ChevronDown,
  Filter,
  X,
  Clock,
  PackageCheck,
  CheckCircle2,
  User,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { formatCurrency } from "@/lib/formatters";
import { CustomerSelector } from "@/features/customers/components/CustomerSelector";
import type { Customer } from "@/features/customers/types/customer.types";
import { useServices } from "@/features/services/hooks/services/useServices";
import { useServiceCategories } from "@/features/services/hooks/categories/useServiceCategories";
import { useBranchContext } from "@/hooks/useBranchContext";
import {
  createSubscriptionSchema,
  type CreateSubscriptionFormValues,
} from "../schemas/subscription.schema";
import type { Service } from "@/features/services/types/service.types";
import type { ServiceCategory } from "@/features/services/types/category.types";
import { useSubscriptionPlans } from "../hooks/useSubscriptionPlans";
import type { SubscriptionPlan } from "../types/plan.types";
import { StaffAttributionSelect } from "@/features/employees/components/StaffAttributionSelect";

interface CreateSubscriptionDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (payload: CreateSubscriptionFormValues) => Promise<void>;
  isLoading: boolean;
  initialCustomerId?: string;
  initialPlan?: SubscriptionPlan | null;
  branchId?: string;
  lockCustomer?: boolean;
}

export function CreateSubscriptionDialog({
  isOpen,
  onClose,
  onSubmit,
  isLoading,
  initialCustomerId,
  initialPlan,
  branchId: propBranchId,
  lockCustomer = false,
}: CreateSubscriptionDialogProps) {
  const {
    availableBranches,
    currentBranch,
    currentBranchId,
    isAllBranchesSelected,
  } = useBranchContext();

  // Derive active selling branch
  const effectiveBranchId =
    propBranchId && propBranchId !== "all"
      ? propBranchId
      : currentBranchId && currentBranchId !== "all" && !isAllBranchesSelected
        ? currentBranchId
        : null;

  const effectiveBranch =
    availableBranches.find((b) => b.id === effectiveBranchId) ||
    (currentBranch?.id === effectiveBranchId ? currentBranch : null);

  const effectiveBranchName =
    effectiveBranch?.name ||
    (effectiveBranchId ? `Branch #${effectiveBranchId.slice(-4)}` : null);

  const [branchValidationError, setBranchValidationError] = useState<
    string | null
  >(null);

  // Multi-Customer Beneficiary Members Mode
  const [isMultiMemberMode, setIsMultiMemberMode] = useState<boolean>(false);
  const [beneficiaryCustomerIds, setBeneficiaryCustomerIds] = useState<
    string[]
  >([]);
  const [activeMemberTab, setActiveMemberTab] = useState<string>("");
  const [memberEntitlementsMap, setMemberEntitlementsMap] = useState<
    Record<string, Array<{ serviceId: string; quantity: number }>>
  >({});
  // Member-level branch access overrides: mode is either "inherit" or "custom"
  const [memberBranchAccessMap, setMemberBranchAccessMap] = useState<
    Record<string, { mode: "inherit" | "custom"; permittedBranchIds: string[] }>
  >({});
  const [customerProfiles, setCustomerProfiles] = useState<
    Record<string, Customer>
  >({});
  const [memberValidationError, setMemberValidationError] = useState<
    string | null
  >(null);
  const [newMemberCandidateId, setNewMemberCandidateId] = useState<string>("");

  // --- TEMPLATE SELECTOR STATE ---
  const [templateSearchQuery, setTemplateSearchQuery] = useState("");
  const [isTemplateSelectorOpen, setIsTemplateSelectorOpen] = useState(false);
  const templateSelectorRef = useRef<HTMLDivElement>(null);

  const [selectedPlanTemplateId, setSelectedPlanTemplateId] = useState<string>(
    initialPlan?.id || (initialPlan as unknown as { _id?: string })?._id || "",
  );

  // --- SERVICE SELECTION SEARCH & CATEGORY FILTER STATE ---
  const [serviceSearchQuery, setServiceSearchQuery] = useState("");
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("all");
  const [isServiceDropdownOpen, setIsServiceDropdownOpen] = useState(false);
  // Optional staff override for gender filtering (default: strict alignment with customer gender)
  const [allowOppositeGenderServices, setAllowOppositeGenderServices] =
    useState<boolean>(false);
  const serviceDropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdowns when clicking outside
  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        templateSelectorRef.current &&
        !templateSelectorRef.current.contains(event.target as Node)
      ) {
        setIsTemplateSelectorOpen(false);
      }
      if (
        serviceDropdownRef.current &&
        !serviceDropdownRef.current.contains(event.target as Node)
      ) {
        setIsServiceDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  // Stable fallback array constants outside/at module level or memoized
  const EMPTY_TEMPLATES: SubscriptionPlan[] = useMemo(() => [], []);
  const EMPTY_SERVICES: Service[] = useMemo(() => [], []);

  // Fetch plan templates
  const { data: plansData } = useSubscriptionPlans({
    isActive: true,
  });
  const planTemplates: SubscriptionPlan[] = useMemo(
    () => plansData?.data || EMPTY_TEMPLATES,
    [plansData?.data, EMPTY_TEMPLATES],
  );

  // Fetch categories
  const { data: categoriesData } = useServiceCategories();
  const categories: ServiceCategory[] = categoriesData?.data || [];

  // Fetch organization-global services
  const { data: servicesData } = useServices({
    limit: "all",
  });
  const allServices: Service[] = useMemo(
    () => servicesData?.data || EMPTY_SERVICES,
    [servicesData?.data, EMPTY_SERVICES],
  );
  const activeServices = useMemo(
    () => allServices.filter((s) => s.isActive),
    [allServices],
  );

  // Lookup map for fast O(1) service info & retail price resolution
  const serviceMap = useMemo(() => {
    const map = new Map<string, Service>();
    allServices.forEach((s) => {
      map.set(s.id, s);
      const withUnderscore = s as unknown as { _id?: string };
      if (withUnderscore._id) {
        map.set(withUnderscore._id, s);
      }
    });
    return map;
  }, [allServices]);

  const todayStr = format(new Date(), "yyyy-MM-dd");
  const sixMonthsLaterStr = format(addMonths(new Date(), 6), "yyyy-MM-dd");

  const resolveServiceId = (raw: unknown, idx: number): string => {
    if (typeof raw === "string" && raw.trim() !== "") return raw;
    if (typeof raw === "object" && raw !== null) {
      const obj = raw as { _id?: string; id?: string };
      return obj._id || obj.id || `unknown-${idx}`;
    }
    return `unknown-${idx}`;
  };

  const initialPlanId =
    initialPlan?.id || (initialPlan as unknown as { _id?: string })?._id || "";
  const defaultPrice = initialPlan?.suggestedPrice ?? 0;
  const defaultEndDate = initialPlan?.validityMonths
    ? format(addMonths(new Date(), initialPlan.validityMonths), "yyyy-MM-dd")
    : sixMonthsLaterStr;
  const defaultEntitlements = initialPlan?.entitlements
    ? initialPlan.entitlements.map((e, idx) => ({
        serviceId: resolveServiceId(e.serviceId, idx),
        quantity: e.quantity,
      }))
    : [];

  const {
    register,
    handleSubmit,
    control,
    setValue,
    getValues,
    reset,
    formState: { errors },
  } = useForm<CreateSubscriptionFormValues>({
    resolver: zodResolver(
      createSubscriptionSchema,
    ) as unknown as Resolver<CreateSubscriptionFormValues>,
    defaultValues: {
      customerId: initialCustomerId || "",
      planId: initialPlanId || undefined,
      branchId: effectiveBranchId || undefined,
      soldByStaffId: null,
      price: defaultPrice,
      entitlements: defaultEntitlements,
      permittedBranchIds: [],
      startDate: todayStr,
      endDate: defaultEndDate,
      notes: "",
    },
  });

  const { append, remove } = useFieldArray({
    control,
    name: "entitlements",
  });

  // Sync form values on modal open
  React.useEffect(() => {
    if (isOpen) {
      const pId =
        initialPlan?.id ||
        (initialPlan as unknown as { _id?: string })?._id ||
        "";
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSelectedPlanTemplateId(pId);
      setTemplateSearchQuery("");
      setIsTemplateSelectorOpen(false);
      setServiceSearchQuery("");
      setSelectedCategoryId("all");
      setIsServiceDropdownOpen(false);
      setIsMultiMemberMode(false);
      setBeneficiaryCustomerIds([]);
      setActiveMemberTab("");
      setMemberEntitlementsMap({});
      setCustomerProfiles({});
      setMemberValidationError(null);
      setNewMemberCandidateId("");
      setAllowOppositeGenderServices(false);

      reset({
        customerId: initialCustomerId || "",
        planId: pId || undefined,
        branchId: effectiveBranchId || undefined,
        soldByStaffId: null,
        price: initialPlan?.suggestedPrice ?? 0,
        entitlements: initialPlan?.entitlements
          ? initialPlan.entitlements.map((e, idx) => ({
              serviceId: resolveServiceId(e.serviceId, idx),
              quantity: e.quantity,
            }))
          : [],
        permittedBranchIds: [],
        startDate: format(new Date(), "yyyy-MM-dd"),
        endDate: initialPlan?.validityMonths
          ? format(
              addMonths(new Date(), initialPlan.validityMonths),
              "yyyy-MM-dd",
            )
          : format(addMonths(new Date(), 6), "yyyy-MM-dd"),
        notes: "",
      });
    }
  }, [isOpen, initialCustomerId, initialPlan, effectiveBranchId, reset]);

  // Reactive form watchers
  const watchedPrice = useWatch({ control, name: "price" }) ?? 0;
  const rawEntitlements = useWatch({ control, name: "entitlements" });
  const watchedEntitlements = useMemo(
    () => rawEntitlements || [],
    [rawEntitlements],
  );
  const watchedPermittedBranches =
    useWatch({ control, name: "permittedBranchIds" }) || [];

  // Active Template Object
  const currentSelectedTemplate = useMemo(() => {
    if (!selectedPlanTemplateId) return null;
    return (
      planTemplates.find(
        (t) =>
          t.id === selectedPlanTemplateId ||
          (t as unknown as { _id?: string })._id === selectedPlanTemplateId,
      ) || null
    );
  }, [planTemplates, selectedPlanTemplateId]);

  // Filtered Templates for Scalable Large Catalogs
  const filteredTemplates = useMemo(() => {
    if (!templateSearchQuery.trim()) return planTemplates;
    const q = templateSearchQuery.toLowerCase();
    return planTemplates.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        (t.description && t.description.toLowerCase().includes(q)),
    );
  }, [planTemplates, templateSearchQuery]);

  // Active beneficiary customer profile & gender context
  const activeBeneficiaryProfile = useMemo(() => {
    if (isMultiMemberMode && activeMemberTab) {
      return customerProfiles[activeMemberTab] || null;
    }
    const currentPayerId = getValues("customerId");
    return (currentPayerId && customerProfiles[currentPayerId]) || null;
  }, [isMultiMemberMode, activeMemberTab, customerProfiles, getValues]);

  // Unified displayed entitlements for current active member or single-member form
  const currentDisplayedEntitlements = useMemo(() => {
    if (isMultiMemberMode && activeMemberTab) {
      return memberEntitlementsMap[activeMemberTab] || [];
    }
    return watchedEntitlements;
  }, [
    isMultiMemberMode,
    activeMemberTab,
    memberEntitlementsMap,
    watchedEntitlements,
  ]);

  // Services strictly eligible for the active customer\'s gender context
  const genderEligibleServices = useMemo(() => {
    return activeServices.filter((service) => {
      if (
        !allowOppositeGenderServices &&
        activeBeneficiaryProfile?.gender &&
        (activeBeneficiaryProfile.gender === "male" ||
          activeBeneficiaryProfile.gender === "female") &&
        service.gender &&
        service.gender !== "unisex" &&
        service.gender !== activeBeneficiaryProfile.gender
      ) {
        return false;
      }
      return true;
    });
  }, [activeServices, activeBeneficiaryProfile, allowOppositeGenderServices]);

  // Eligible count per category based on active gender context
  const categoryEligibleCountMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const service of genderEligibleServices) {
      const rawCatId =
        typeof service.categoryId === "object" && service.categoryId !== null
          ? service.categoryId._id ||
            (service.categoryId as unknown as { id?: string }).id
          : service.categoryId;
      if (rawCatId) {
        map.set(rawCatId, (map.get(rawCatId) || 0) + 1);
      }
    }
    return map;
  }, [genderEligibleServices]);

  // Filtered Services for Search & Category Selection
  const filteredServices = useMemo(() => {
    const selectedIds = new Set(
      currentDisplayedEntitlements.map((e) => e.serviceId),
    );

    return genderEligibleServices.filter((service) => {
      // 1. Exclude already added services
      if (selectedIds.has(service.id)) return false;

      // 2. Category Filter
      if (selectedCategoryId !== "all") {
        const rawCatId =
          typeof service.categoryId === "object" && service.categoryId !== null
            ? service.categoryId._id ||
              (service.categoryId as unknown as { id?: string }).id
            : service.categoryId;
        if (rawCatId !== selectedCategoryId) return false;
      }

      // 3. Search query filter
      if (serviceSearchQuery.trim()) {
        const q = serviceSearchQuery.toLowerCase();
        const matchesName = service.name.toLowerCase().includes(q);
        const matchesCode = service.code?.toLowerCase().includes(q);
        return matchesName || matchesCode;
      }

      return true;
    });
  }, [
    genderEligibleServices,
    currentDisplayedEntitlements,
    selectedCategoryId,
    serviceSearchQuery,
  ]);

  // Compute total retail value, total session count, and customer savings across all members
  const financialSummary = useMemo(() => {
    let totalRetailValue = 0;
    let totalSessions = 0;

    const allAllocations: Array<{ serviceId: string; quantity: number }> =
      isMultiMemberMode && beneficiaryCustomerIds.length > 0
        ? beneficiaryCustomerIds.flatMap(
            (cId) => memberEntitlementsMap[cId] || [],
          )
        : watchedEntitlements;

    allAllocations.forEach((ent) => {
      const svc = serviceMap.get(ent.serviceId);
      const retailPrice = svc?.basePrice ?? svc?.pricing?.basePrice ?? 0;
      const qty =
        typeof ent.quantity === "number" && !isNaN(ent.quantity)
          ? ent.quantity
          : 0;
      totalRetailValue += retailPrice * qty;
      totalSessions += qty;
    });

    const numericSalePrice =
      typeof watchedPrice === "number" && !isNaN(watchedPrice)
        ? watchedPrice
        : 0;
    const customerSavings = Math.max(0, totalRetailValue - numericSalePrice);
    const savingsPercent =
      totalRetailValue > 0 && customerSavings > 0
        ? Math.round((customerSavings / totalRetailValue) * 100)
        : 0;

    return {
      totalRetailValue,
      totalSessions,
      numericSalePrice,
      customerSavings,
      savingsPercent,
    };
  }, [
    isMultiMemberMode,
    beneficiaryCustomerIds,
    memberEntitlementsMap,
    watchedEntitlements,
    watchedPrice,
    serviceMap,
  ]);

  const handleSelectService = (serviceId: string) => {
    setMemberValidationError(null);
    if (isMultiMemberMode && activeMemberTab) {
      setMemberEntitlementsMap((prev) => {
        const currentList = prev[activeMemberTab] || [];
        if (currentList.some((e) => e.serviceId === serviceId)) return prev;
        const updatedList = [...currentList, { serviceId, quantity: 1 }];
        const nextMap = { ...prev, [activeMemberTab]: updatedList };
        // Sync RHF members
        setValue(
          "members",
          beneficiaryCustomerIds.map((cId) => ({
            customerId: cId,
            permittedBranchIds: getValues("permittedBranchIds") || [],
            notes: getValues("notes") || undefined,
            entitlements: (nextMap[cId] || []).map((e) => ({
              serviceId: e.serviceId,
              quantity: Math.max(1, Number(e.quantity) || 1),
            })),
          })),
          { shouldValidate: true },
        );
        return nextMap;
      });
    } else {
      append({
        serviceId,
        quantity: 1,
      });
    }

    setServiceSearchQuery("");
    setIsServiceDropdownOpen(false);
  };

  const handleRemoveService = (serviceId: string, index: number) => {
    setMemberValidationError(null);
    if (isMultiMemberMode && activeMemberTab) {
      setMemberEntitlementsMap((prev) => {
        const nextList = (prev[activeMemberTab] || []).filter(
          (e) => e.serviceId !== serviceId,
        );
        const nextMap = { ...prev, [activeMemberTab]: nextList };
        setValue(
          "members",
          beneficiaryCustomerIds.map((cId) => ({
            customerId: cId,
            permittedBranchIds: getValues("permittedBranchIds") || [],
            notes: getValues("notes") || undefined,
            entitlements: (nextMap[cId] || []).map((e) => ({
              serviceId: e.serviceId,
              quantity: Math.max(1, Number(e.quantity) || 1),
            })),
          })),
          { shouldValidate: true },
        );
        return nextMap;
      });
    } else {
      remove(index);
    }
  };

  const handleQuantityChange = (
    serviceId: string,
    index: number,
    newQuantity: number,
  ) => {
    const qty = Math.max(1, Math.floor(newQuantity) || 1);
    if (isMultiMemberMode && activeMemberTab) {
      setMemberEntitlementsMap((prev) => {
        const nextList = (prev[activeMemberTab] || []).map((e) =>
          e.serviceId === serviceId ? { ...e, quantity: qty } : e,
        );
        const nextMap = { ...prev, [activeMemberTab]: nextList };
        setValue(
          "members",
          beneficiaryCustomerIds.map((cId) => ({
            customerId: cId,
            permittedBranchIds: getValues("permittedBranchIds") || [],
            notes: getValues("notes") || undefined,
            entitlements: (nextMap[cId] || []).map((e) => ({
              serviceId: e.serviceId,
              quantity: Math.max(1, Number(e.quantity) || 1),
            })),
          })),
          { shouldValidate: true },
        );
        return nextMap;
      });
    } else {
      setValue(`entitlements.${index}.quantity`, qty, {
        shouldValidate: true,
      });
    }
  };

  const handleApplyPlanTemplate = (planId: string) => {
    setSelectedPlanTemplateId(planId);
    setIsTemplateSelectorOpen(false);
    setTemplateSearchQuery("");

    if (!planId) {
      setValue("planId", undefined, { shouldValidate: true });
      return;
    }
    const match = planTemplates.find(
      (p: SubscriptionPlan) =>
        p.id === planId || (p as unknown as { _id?: string })._id === planId,
    );
    if (!match) return;

    setValue("planId", planId, { shouldValidate: true });
    setValue("price", match.suggestedPrice, { shouldValidate: true });

    const end = format(
      addMonths(new Date(), match.validityMonths || 6),
      "yyyy-MM-dd",
    );
    setValue("endDate", end, { shouldValidate: true });

    const resolvedPlanEntitlements = match.entitlements.map((e, idx) => ({
      serviceId: resolveServiceId(e.serviceId, idx),
      quantity: e.quantity,
    }));

    setValue("entitlements", resolvedPlanEntitlements, {
      shouldValidate: true,
    });

    if (isMultiMemberMode && activeMemberTab) {
      setMemberEntitlementsMap((prev) => ({
        ...prev,
        [activeMemberTab]: resolvedPlanEntitlements,
      }));
    }
  };

  const toggleBranch = (branchId: string) => {
    const current = watchedPermittedBranches;
    let nextBranches: string[];
    if (current.includes(branchId)) {
      nextBranches = current.filter((id) => id !== branchId);
      setValue("permittedBranchIds", nextBranches, { shouldValidate: true });
    } else {
      nextBranches = [...current, branchId];
      setValue("permittedBranchIds", nextBranches, { shouldValidate: true });
    }

    // Constraint propagation: If a branch was removed from the subscription level (and subscription is not unrestricted/empty),
    // prune it from all beneficiaries currently configured with custom branch overrides.
    if (nextBranches.length > 0) {
      setMemberBranchAccessMap((prev) => {
        let changed = false;
        const updated = { ...prev };
        for (const [cId, config] of Object.entries(updated)) {
          if (config.mode === "custom") {
            const filteredCustom = config.permittedBranchIds.filter((b) =>
              nextBranches.includes(b),
            );
            if (filteredCustom.length !== config.permittedBranchIds.length) {
              changed = true;
              updated[cId] = {
                ...config,
                permittedBranchIds: filteredCustom,
              };
            }
          }
        }
        return changed ? updated : prev;
      });
    }
  };

  const handleFormSubmit = async (data: CreateSubscriptionFormValues) => {
    setBranchValidationError(null);
    setMemberValidationError(null);

    if (!effectiveBranchId) {
      setBranchValidationError(
        "Please select a specific selling branch before creating a subscription. Subscription sale invoices cannot be issued under 'All Branches' or without an active branch selection.",
      );
      return;
    }

    let finalPayload: CreateSubscriptionFormValues;

    if (isMultiMemberMode && beneficiaryCustomerIds.length > 0) {
      // Validate that every beneficiary has at least 1 service entitlement
      for (const cId of beneficiaryCustomerIds) {
        const memEnts = memberEntitlementsMap[cId] || [];
        if (memEnts.length === 0) {
          const profile = customerProfiles[cId];
          const memberLabel = profile
            ? profile.name
            : `Member #${cId.slice(-4)}`;
          setMemberValidationError(
            `Please configure at least one service entitlement for ${memberLabel}.`,
          );
          setActiveMemberTab(cId);
          return;
        }
      }

      const membersPayload = beneficiaryCustomerIds.map((cId) => {
        const branchConfig = memberBranchAccessMap[cId];
        // If mode === "custom", use explicitly specified branch IDs intersected with branches allowed at subscription level
        // If mode === "inherit" or unspecified, send [] to indicate inherited subscription-level branch access per backend contract
        const memberBranches =
          branchConfig?.mode === "custom"
            ? data.permittedBranchIds && data.permittedBranchIds.length > 0
              ? branchConfig.permittedBranchIds.filter((bId) =>
                  data.permittedBranchIds.includes(bId),
                )
              : branchConfig.permittedBranchIds
            : [];

        return {
          customerId: cId,
          permittedBranchIds: memberBranches,
          notes: data.notes?.trim() || undefined,
          entitlements: (memberEntitlementsMap[cId] || []).map((e) => ({
            serviceId: e.serviceId,
            quantity: Math.max(1, Number(e.quantity) || 1),
          })),
        };
      });

      // Canonical multi-member payload:
      // Canonical customer entitlements reside exclusively under members[].
      // Root-level entitlements is omitted to prevent legacy single-member overwrites.
      finalPayload = {
        ...data,
        payerCustomerId: data.customerId,
        customerId: data.customerId,
        members: membersPayload,
        entitlements: undefined,
      };
    } else {
      // Canonical single-member payload (also covers the case where the user enabled
      // Multi-Member mode but forgot to keep/add extra members beyond the payer).
      const singleMemberEntitlements = (data.entitlements || []).map((e) => ({
        serviceId: e.serviceId,
        quantity: Math.max(1, Number(e.quantity) || 1),
      }));

      if (isMultiMemberMode && singleMemberEntitlements.length === 0) {
        setMemberValidationError(
          "Please add at least one member with service entitlements, or switch to Single mode.",
        );
        return;
      }

      finalPayload = {
        ...data,
        payerCustomerId: data.customerId,
        customerId: data.customerId,
        members: [
          {
            customerId: data.customerId,
            permittedBranchIds: data.permittedBranchIds || [],
            notes: data.notes?.trim() || undefined,
            entitlements: singleMemberEntitlements,
          },
        ],
        entitlements: singleMemberEntitlements,
      };
    }

    await onSubmit({
      ...finalPayload,
      branchId: effectiveBranchId || undefined,
    });
    reset();
  };

  const handleFormInvalid = () => {
    if (isMultiMemberMode && beneficiaryCustomerIds.length === 0) {
      setMemberValidationError(
        "Please add at least one member with service entitlements, or switch to Single mode.",
      );
      return;
    }
    if (isMultiMemberMode && beneficiaryCustomerIds.length > 0) {
      for (const cId of beneficiaryCustomerIds) {
        const memEnts = memberEntitlementsMap[cId] || [];
        if (memEnts.length === 0) {
          const profile = customerProfiles[cId];
          const memberLabel = profile
            ? profile.name
            : `Member #${cId.slice(-4)}`;
          setMemberValidationError(
            `Please configure at least one service entitlement for ${memberLabel}.`,
          );
          setActiveMemberTab(cId);
          return;
        }
      }
    }
  };

  if (!isOpen) return null;

  return (
    <form
      onSubmit={handleSubmit(handleFormSubmit, handleFormInvalid)}
      className="space-y-6 pt-1 text-foreground"
    >
      {/* 1. HERO CONTEXT BANNER & SELLING BRANCH STATUS */}
      <div className="relative overflow-hidden rounded-2xl border border-primary/25 bg-linear-to-br from-primary/10 via-primary/5 to-transparent p-4 sm:p-5 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5 flex-1 min-w-0">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-primary/20 text-primary shrink-0 ring-1 ring-primary/30">
                <Layers className="h-4 w-4" />
              </span>
              <h3 className="text-base sm:text-lg font-bold tracking-tight text-foreground">
                Sell Customer Subscription
              </h3>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Issue prepaid service entitlements, allocate sessions to family
              members or beneficiaries, configure validity, and generate a sale
              invoice.
            </p>
          </div>

          {/* Branch Pill */}
          {!effectiveBranchId ? (
            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-destructive/10 border border-destructive/30 text-destructive text-xs font-semibold shrink-0">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>Active Selling Branch Required</span>
            </div>
          ) : (
            <div className="inline-flex items-center gap-2.5 px-4 py-2 rounded-xl bg-background/90 backdrop-blur-md border border-border shadow-xs shrink-0">
              <Building2 className="h-4 w-4 text-primary shrink-0" />
              <div className="text-left text-xs">
                <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider block">
                  Selling Branch:
                </span>
                <span className="font-bold text-foreground">
                  {effectiveBranchName}
                </span>
              </div>
            </div>
          )}
        </div>

        {!effectiveBranchId && (
          <div className="mt-3.5 p-3 rounded-xl bg-destructive/10 border border-destructive/25 text-xs text-destructive flex items-center gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>
              Subscription creation and sale invoice generation require an
              active branch selection. Please select an active branch from the
              top header switcher before proceeding.
            </span>
          </div>
        )}
      </div>

      {branchValidationError && (
        <div className="p-3.5 bg-destructive/10 border border-destructive/30 rounded-xl text-xs text-destructive flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{branchValidationError}</span>
        </div>
      )}

      {/* 2. PRODUCTION-GRADE SEARCHABLE TEMPLATE SELECTOR */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-primary" />
            <span>Package Template</span>
          </label>
          <span className="text-[11px] text-muted-foreground font-medium">
            {planTemplates.length} configured package
            {planTemplates.length === 1 ? "" : "s"}
          </span>
        </div>

        <div ref={templateSelectorRef} className="relative">
          {/* Main Selected Template Display / Dropdown Trigger */}
          <div
            onClick={() => setIsTemplateSelectorOpen((prev) => !prev)}
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl border border-input bg-background hover:border-primary/50 transition-all cursor-pointer shadow-xs group"
          >
            <div className="flex items-start sm:items-center gap-3.5 min-w-0 flex-1">
              <div className="h-11 w-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0 border border-primary/20 group-hover:bg-primary/15 transition-colors">
                <PackageCheck className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-bold text-sm text-foreground">
                    {currentSelectedTemplate
                      ? currentSelectedTemplate.name
                      : "Custom Package (From Scratch)"}
                  </span>
                  {currentSelectedTemplate ? (
                    <Badge variant="default" className="text-[10px] font-bold">
                      Standardized Plan
                    </Badge>
                  ) : (
                    <Badge
                      variant="muted"
                      className="text-[10px] font-semibold"
                    >
                      Bespoke Package
                    </Badge>
                  )}
                </div>
                <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                  {currentSelectedTemplate
                    ? currentSelectedTemplate.description ||
                      `Suggested ${formatCurrency(currentSelectedTemplate.suggestedPrice || 0)}  Valid for ${
                        currentSelectedTemplate.validityMonths || 6
                      } months  ${
                        currentSelectedTemplate.entitlements?.length || 0
                      } bundled services`
                    : "No preset template selected. Freely pick services and set custom pricing."}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-3.5 shrink-0 pt-2.5 sm:pt-0 border-t sm:border-t-0 border-border/60">
              {currentSelectedTemplate && (
                <div className="text-right">
                  <span className="text-[10px] uppercase font-bold text-muted-foreground block">
                    Suggested Price
                  </span>
                  <span className="text-sm font-extrabold text-foreground">
                    {formatCurrency(
                      currentSelectedTemplate.suggestedPrice || 0,
                    )}
                  </span>
                </div>
              )}
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-muted/60 text-foreground text-xs font-semibold group-hover:bg-primary group-hover:text-primary-foreground transition-all">
                <span>Browse Plans</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform duration-200 ${
                    isTemplateSelectorOpen ? "rotate-180" : ""
                  }`}
                />
              </div>
            </div>
          </div>

          {/* Interactive Popover Modal/Panel with Complete Details & Filter */}
          {isTemplateSelectorOpen && (
            <div className="absolute z-40 left-0 right-0 mt-2 p-3.5 bg-popover text-popover-foreground rounded-2xl border border-border shadow-2xl space-y-3 animate-in fade-in zoom-in-95 duration-150 max-h-105 flex flex-col">
              {/* Search Bar */}
              <div className="relative shrink-0">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <input
                  type="text"
                  autoFocus
                  value={templateSearchQuery}
                  onChange={(e) => setTemplateSearchQuery(e.target.value)}
                  placeholder="Search package templates by name or description..."
                  className="w-full h-9 pl-9 pr-8 text-xs rounded-xl border border-input bg-background focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
                {templateSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setTemplateSearchQuery("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {/* Scrollable Templates List */}
              <div className="overflow-y-auto space-y-2 pr-1 flex-1 scrollbar-thin">
                {/* Custom / From Scratch Item */}
                <button
                  type="button"
                  onClick={() => handleApplyPlanTemplate("")}
                  className={`w-full text-left p-3.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                    !selectedPlanTemplateId
                      ? "border-primary bg-primary/10 shadow-xs"
                      : "border-border/70 bg-background hover:bg-muted/40 hover:border-border"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="h-9 w-9 rounded-lg bg-muted flex items-center justify-center shrink-0">
                      <Sparkles className="h-4 w-4 text-muted-foreground" />
                    </div>
                    <div>
                      <span className="font-bold text-xs text-foreground block">
                        Custom Package (Start from scratch)
                      </span>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Freely configure custom service entitlements, rates, and
                        validity periods.
                      </p>
                    </div>
                  </div>
                  {!selectedPlanTemplateId && (
                    <CheckCircle2 className="h-4 w-4 text-primary shrink-0" />
                  )}
                </button>

                {/* Template Items */}
                {filteredTemplates.map((template) => {
                  const isSelected =
                    selectedPlanTemplateId === template.id ||
                    selectedPlanTemplateId ===
                      (template as unknown as { _id?: string })._id;

                  const serviceNamesSummary = template.entitlements
                    ?.map((ent, idx) => {
                      const id = resolveServiceId(ent.serviceId, idx);
                      const svc = serviceMap.get(id);
                      return `${ent.quantity}x ${svc?.name || ent.serviceName || "Service"}`;
                    })
                    .join(", ");

                  return (
                    <button
                      key={template.id}
                      type="button"
                      onClick={() => handleApplyPlanTemplate(template.id)}
                      className={`w-full text-left p-3.5 rounded-xl border transition-all cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        isSelected
                          ? "border-primary bg-primary/10 shadow-xs ring-1 ring-primary"
                          : "border-border/70 bg-background hover:bg-muted/40 hover:border-border"
                      }`}
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-xs sm:text-sm text-foreground">
                            {template.name}
                          </span>
                          {isSelected && (
                            <span className="text-[10px] bg-primary text-primary-foreground font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-1">
                              <Check className="h-3 w-3 stroke-3" /> Active
                            </span>
                          )}
                        </div>

                        {template.description && (
                          <p className="text-xs text-muted-foreground leading-normal">
                            {template.description}
                          </p>
                        )}

                        {/* Complete Services List Preview */}
                        <div className="flex items-start gap-1.5 text-[11px] text-muted-foreground pt-0.5">
                          <Layers className="h-3.5 w-3.5 text-primary/70 shrink-0 mt-0.5" />
                          <span className="leading-snug">
                            <strong>Includes:</strong>{" "}
                            {serviceNamesSummary ||
                              `${template.entitlements?.length || 0} services`}
                          </span>
                        </div>
                      </div>

                      <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-center gap-1 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-border/50">
                        <span className="text-xs sm:text-sm font-extrabold text-foreground">
                          {formatCurrency(template.suggestedPrice || 0)}
                        </span>
                        <span className="text-[10px] text-muted-foreground bg-muted px-2 py-0.5 rounded-md font-medium">
                          {template.validityMonths || 6} months validity
                        </span>
                      </div>
                    </button>
                  );
                })}

                {filteredTemplates.length === 0 && (
                  <div className="p-4 rounded-xl border border-dashed border-border text-center text-xs text-muted-foreground">
                    No templates matching &ldquo;{templateSearchQuery}&rdquo;
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 3. PAYER & BENEFICIARIES SELECTION */}
      <div className="space-y-4 p-4 sm:p-5 rounded-2xl border border-border/90 bg-card shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border/60 pb-3">
          <div className="flex items-center gap-2 min-w-0">
            <User className="h-4 w-4 text-primary shrink-0" />
            <h4 className="text-xs font-bold uppercase tracking-wider text-foreground truncate">
              Customer Membership & Financial Responsibility
            </h4>
          </div>

          {/* Production-Grade Segmented Membership Switch */}
          <div className="inline-flex items-center p-1 rounded-lg bg-muted/80 border border-border/80 shadow-2xs shrink-0 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => {
                if (isMultiMemberMode) {
                  setIsMultiMemberMode(false);
                  setMemberValidationError(null);
                }
              }}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                !isMultiMemberMode
                  ? "bg-background text-foreground shadow-xs ring-1 ring-border/60 font-bold"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <User className="h-3.5 w-3.5 shrink-0" />
              <span>Single</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (!isMultiMemberMode) {
                  setIsMultiMemberMode(true);
                  setMemberValidationError(null);
                  const currentPayer = getValues("customerId");
                  if (
                    currentPayer &&
                    !beneficiaryCustomerIds.includes(currentPayer)
                  ) {
                    setBeneficiaryCustomerIds([currentPayer]);
                    setActiveMemberTab(currentPayer);
                    setMemberEntitlementsMap({
                      [currentPayer]: [...(getValues("entitlements") || [])],
                    });
                  }
                }
              }}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                isMultiMemberMode
                  ? "bg-primary text-primary-foreground shadow-xs font-bold"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Users className="h-3.5 w-3.5 shrink-0" />
              <span>Multi-Member</span>
              <span className="sr-only">+ Enable Family / Multi-Member</span>
            </button>
          </div>
        </div>

        {/* Payer Selection */}
        <div className="space-y-1.5">
          <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <span>Payer Customer (Purchases & Pays for Package)</span>
              <span className="text-destructive">*</span>
            </span>
            <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-primary/10 text-primary">
              {lockCustomer ? "Locked to Workspace Customer" : "Invoice Owner"}
            </span>
          </label>
          <Controller
            name="customerId"
            control={control}
            render={({ field }) => (
              <CustomerSelector
                value={field.value}
                onChange={(id, customer) => {
                  field.onChange(id);
                  if (customer && id) {
                    setCustomerProfiles((prev) => ({
                      ...prev,
                      [id]: customer,
                    }));
                  }
                  if (
                    isMultiMemberMode &&
                    beneficiaryCustomerIds.length === 0 &&
                    id
                  ) {
                    setBeneficiaryCustomerIds([id]);
                    setActiveMemberTab(id);
                    setMemberEntitlementsMap({
                      [id]: [...(getValues("entitlements") || [])],
                    });
                  }
                }}
                branchId={effectiveBranchId || undefined}
                error={errors.customerId?.message}
                disabled={lockCustomer || isLoading}
              />
            )}
          />
        </div>

        {/* Multi-Member Beneficiaries Management */}
        {isMultiMemberMode && (
          <div className="pt-4 border-t border-border/60 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div>
                <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-primary" />
                  Beneficiary Members ({beneficiaryCustomerIds.length})
                </span>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Add family members or friends who can consume this
                  subscription&apos;s prepaid services.
                </p>
              </div>

              {/* Include Payer Quick Button */}
              {getValues("customerId") &&
                !beneficiaryCustomerIds.includes(getValues("customerId")) && (
                  <button
                    type="button"
                    onClick={() => {
                      const payer = getValues("customerId");
                      if (payer) {
                        setBeneficiaryCustomerIds((prev) => [payer, ...prev]);
                        setActiveMemberTab(payer);
                        setMemberEntitlementsMap((prev) => ({
                          ...prev,
                          [payer]: prev[payer] || [
                            ...(getValues("entitlements") || []),
                          ],
                        }));
                      }
                    }}
                    className="text-xs px-3 py-1.5 rounded-lg bg-primary/10 text-primary hover:bg-primary/20 font-bold transition-colors flex items-center gap-1 cursor-pointer self-start sm:self-auto"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Include Payer as Beneficiary
                  </button>
                )}
            </div>

            {/* Add New Beneficiary Selector */}
            <div className="p-3.5 rounded-xl border border-dashed border-border bg-muted/20 space-y-2">
              <span className="text-xs font-semibold text-muted-foreground block">
                Add another beneficiary customer:
              </span>
              <div className="flex items-center gap-2.5">
                <div className="flex-1 min-w-0">
                  <CustomerSelector
                    value={newMemberCandidateId}
                    onChange={(id, customer) => {
                      setNewMemberCandidateId(id);
                      if (customer && id) {
                        setCustomerProfiles((prev) => ({
                          ...prev,
                          [id]: customer,
                        }));
                      }
                    }}
                    branchId={effectiveBranchId || undefined}
                    disabled={isLoading}
                  />
                </div>
                <Button
                  type="button"
                  size="sm"
                  disabled={
                    !newMemberCandidateId ||
                    beneficiaryCustomerIds.includes(newMemberCandidateId)
                  }
                  onClick={() => {
                    if (
                      newMemberCandidateId &&
                      !beneficiaryCustomerIds.includes(newMemberCandidateId)
                    ) {
                      setMemberValidationError(null);
                      setBeneficiaryCustomerIds((prev) => [
                        ...prev,
                        newMemberCandidateId,
                      ]);
                      setActiveMemberTab(newMemberCandidateId);
                      setMemberEntitlementsMap((prev) => ({
                        ...prev,
                        [newMemberCandidateId]:
                          prev[newMemberCandidateId] || [],
                      }));
                      setNewMemberCandidateId("");
                    }
                  }}
                  className="h-10 text-xs px-3.5 font-bold cursor-pointer shrink-0"
                >
                  <Plus className="h-3.5 w-3.5 mr-1" />
                  Add Member
                </Button>
              </div>
            </div>

            {/* Beneficiaries List Chips */}
            {beneficiaryCustomerIds.length > 0 && (
              <div className="space-y-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">
                  Configured Members (Click to select & allocate services):
                </span>
                <div className="flex flex-wrap gap-2">
                  {beneficiaryCustomerIds.map((cId) => {
                    const isPayer = cId === getValues("customerId");
                    const isSelected = activeMemberTab === cId;
                    const entCount = (memberEntitlementsMap[cId] || []).length;
                    const profile = customerProfiles[cId];
                    const memberName = profile
                      ? profile.name
                      : isPayer
                        ? "Payer (Member)"
                        : `Member #${cId.slice(-4)}`;

                    return (
                      <div
                        key={cId}
                        onClick={() => {
                          setMemberValidationError(null);
                          setActiveMemberTab(cId);
                        }}
                        className={`px-3.5 py-2 rounded-xl border text-xs flex items-center gap-2.5 cursor-pointer transition-all ${
                          isSelected
                            ? "bg-primary text-primary-foreground border-primary shadow-xs font-bold ring-2 ring-primary/20"
                            : "bg-background text-foreground border-border hover:bg-muted/50 font-medium"
                        }`}
                      >
                        <User className="h-3.5 w-3.5" />
                        <span className="whitespace-normal">{memberName}</span>
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
                            isSelected
                              ? "bg-primary-foreground/20 text-primary-foreground"
                              : "bg-muted text-muted-foreground"
                          }`}
                        >
                          {entCount} svc
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setMemberValidationError(null);
                            setBeneficiaryCustomerIds((prev) =>
                              prev.filter((id) => id !== cId),
                            );
                            setMemberEntitlementsMap((prev) => {
                              const copy = { ...prev };
                              delete copy[cId];
                              return copy;
                            });
                            setMemberBranchAccessMap((prev) => {
                              const copy = { ...prev };
                              delete copy[cId];
                              return copy;
                            });
                            if (activeMemberTab === cId) {
                              const remaining = beneficiaryCustomerIds.filter(
                                (id) => id !== cId,
                              );
                              setActiveMemberTab(remaining[0] || "");
                            }
                          }}
                          className={`p-1 rounded-full hover:bg-black/20 ${
                            isSelected
                              ? "text-primary-foreground"
                              : "text-muted-foreground hover:text-destructive"
                          }`}
                          title="Remove Beneficiary"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {memberValidationError && beneficiaryCustomerIds.length === 0 && (
              <p
                role="alert"
                className="text-xs text-destructive flex items-center gap-1.5 font-medium"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                {memberValidationError}
              </p>
            )}
          </div>
        )}
      </div>

      {/* 4. SERVICE ENTITLEMENTS BUILDER */}
      <div className="space-y-4 rounded-2xl border border-border/90 bg-muted/20 p-4 sm:p-5">
        <div className="space-y-2.5 border-b border-border/60 pb-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <Layers className="h-4 w-4 text-primary shrink-0" />
              <h4 className="text-xs font-bold uppercase tracking-wider text-foreground truncate">
                Package Service Entitlements{" "}
                <span className="text-destructive">*</span>
              </h4>
            </div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-bold shrink-0 whitespace-nowrap shadow-2xs">
              <span>{financialSummary.totalSessions} Total Sessions</span>
              <span className="opacity-40">•</span>
              <span className="font-medium text-[11px]">
                {isMultiMemberMode
                  ? `${beneficiaryCustomerIds.length} ${beneficiaryCustomerIds.length === 1 ? "Member" : "Members"}`
                  : `${currentDisplayedEntitlements.length} ${currentDisplayedEntitlements.length === 1 ? "Service" : "Services"}`}
              </span>
            </div>
          </div>

          {/* Dedicated Sub-bar for Multi-Member Active Allocation Target */}
          {isMultiMemberMode && activeMemberTab && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-background border border-primary/20 shadow-2xs">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <span className="flex h-2 w-2 rounded-full bg-primary animate-pulse shrink-0" />
                  <span className="text-xs text-muted-foreground shrink-0 font-medium">
                    Allocating services for:
                  </span>
                  <span
                    className="text-xs font-bold text-foreground truncate max-w-60 sm:max-w-90"
                    title={customerProfiles[activeMemberTab]?.name || "Member"}
                  >
                    {customerProfiles[activeMemberTab]?.name ||
                      (activeMemberTab === getValues("customerId")
                        ? "Payer"
                        : `Member #${activeMemberTab.slice(-4)}`)}
                  </span>
                  {customerProfiles[activeMemberTab]?.gender && (
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-secondary text-secondary-foreground shrink-0">
                      {customerProfiles[activeMemberTab].gender}
                    </span>
                  )}
                  {customerProfiles[activeMemberTab]?.phone && (
                    <span className="text-[11px] text-muted-foreground hidden sm:inline shrink-0 font-mono">
                      ({customerProfiles[activeMemberTab].phone})
                    </span>
                  )}
                </div>
                <span className="text-[11px] font-bold text-primary bg-primary/10 px-2.5 py-0.5 rounded-md shrink-0 whitespace-nowrap">
                  {currentDisplayedEntitlements.length}{" "}
                  {currentDisplayedEntitlements.length === 1
                    ? "service"
                    : "services"}{" "}
                  added
                </span>
              </div>

              {/* Individual Beneficiary Branch Access Selector */}
              <div className="p-2.5 rounded-xl border border-border/80 bg-background/80 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-muted-foreground flex items-center gap-1.5">
                    <Building2 className="h-3.5 w-3.5 text-primary" />
                    Beneficiary Branch Access:
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setMemberBranchAccessMap((prev) => ({
                          ...prev,
                          [activeMemberTab]: {
                            mode: "inherit",
                            permittedBranchIds: [],
                          },
                        }));
                      }}
                      className={`px-2 py-0.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                        (memberBranchAccessMap[activeMemberTab]?.mode ??
                          "inherit") === "inherit"
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      Same as Plan
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMemberBranchAccessMap((prev) => {
                          const existingCustom =
                            prev[activeMemberTab]?.permittedBranchIds || [];
                          // When switching to custom, ensure existing branch selections are strictly validated against current plan branches
                          const validCustom =
                            watchedPermittedBranches.length > 0
                              ? existingCustom.filter((bId) =>
                                  watchedPermittedBranches.includes(bId),
                                )
                              : existingCustom;
                          const initialBranches =
                            validCustom.length > 0
                              ? validCustom
                              : watchedPermittedBranches.length > 0
                                ? [watchedPermittedBranches[0]]
                                : [];

                          return {
                            ...prev,
                            [activeMemberTab]: {
                              mode: "custom",
                              permittedBranchIds: initialBranches,
                            },
                          };
                        });
                      }}
                      className={`px-2 py-0.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                        memberBranchAccessMap[activeMemberTab]?.mode ===
                        "custom"
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      Custom Branches
                    </button>
                  </div>
                </div>

                {memberBranchAccessMap[activeMemberTab]?.mode === "custom" && (
                  <div className="pt-1.5 border-t border-border/60">
                    <span className="text-[10px] text-muted-foreground block mb-1.5">
                      Allowed redemption branches for this beneficiary (must be
                      within plan branches):
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {(watchedPermittedBranches.length > 0
                        ? availableBranches.filter((b) =>
                            watchedPermittedBranches.includes(b.id),
                          )
                        : availableBranches
                      ).map((b) => {
                        const currentCustom =
                          memberBranchAccessMap[activeMemberTab]
                            ?.permittedBranchIds || [];
                        const isSelected = currentCustom.includes(b.id);
                        return (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => {
                              const nextBranches = isSelected
                                ? currentCustom.filter((id) => id !== b.id)
                                : [...currentCustom, b.id];
                              setMemberBranchAccessMap((prev) => ({
                                ...prev,
                                [activeMemberTab]: {
                                  mode: "custom",
                                  permittedBranchIds: nextBranches,
                                },
                              }));
                            }}
                            className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                              isSelected
                                ? "bg-primary/20 text-primary border border-primary/40 font-bold"
                                : "bg-muted text-muted-foreground hover:text-foreground border border-transparent"
                            }`}
                          >
                            {b.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Searchable & Filterable Service Picker Dropdown */}
        <div ref={serviceDropdownRef} className="relative">
          <label className="text-xs font-semibold text-muted-foreground block mb-1.5">
            Add service to package:
          </label>

          {/* Trigger Input */}
          <div
            onClick={() => setIsServiceDropdownOpen((prev) => !prev)}
            className="flex items-center justify-between w-full h-11 px-4 rounded-xl border border-input bg-background cursor-pointer hover:border-primary/50 transition-colors shadow-2xs text-xs"
          >
            <div className="flex items-center gap-2.5 text-muted-foreground">
              <Search className="h-4 w-4 text-primary/70 shrink-0" />
              <span>
                {isServiceDropdownOpen
                  ? "Type or select below..."
                  : "Search & add services by category..."}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-muted-foreground bg-muted px-2 py-0.5 rounded-md font-medium">
                {genderEligibleServices.length} eligible
              </span>
              <ChevronDown
                className={`h-4 w-4 text-muted-foreground transition-transform duration-200 ${
                  isServiceDropdownOpen ? "rotate-180" : ""
                }`}
              />
            </div>
          </div>

          {/* Popover / Dropdown Menu with Category Filter & Instant Search */}
          {isServiceDropdownOpen && (
            <div className="absolute z-30 left-0 right-0 mt-2 p-3.5 bg-popover text-popover-foreground rounded-2xl border border-border shadow-xl space-y-3 animate-in fade-in zoom-in-95 duration-150">
              {/* Search Bar Inside Dropdown */}
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <input
                  type="text"
                  autoFocus
                  value={serviceSearchQuery}
                  onChange={(e) => setServiceSearchQuery(e.target.value)}
                  placeholder="Filter services by name or code..."
                  className="w-full h-9 pl-9 pr-8 text-xs rounded-xl border border-input bg-background focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
                {serviceSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setServiceSearchQuery("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {/* Gender Eligibility Indicator & Staff Override Toggle */}
              {activeBeneficiaryProfile?.gender &&
                (activeBeneficiaryProfile.gender === "male" ||
                  activeBeneficiaryProfile.gender === "female") && (
                  <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-muted/60 border border-border/70 text-xs">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Filter className="h-3.5 w-3.5 text-primary shrink-0" />
                      <span className="text-[11px] text-muted-foreground truncate">
                        Filtered for{" "}
                        <strong className="text-foreground capitalize">
                          {activeBeneficiaryProfile.gender}
                        </strong>{" "}
                        &amp;{" "}
                        <span className="font-semibold text-foreground">
                          Unisex
                        </span>{" "}
                        services
                      </span>
                    </div>
                    <label className="flex items-center gap-1.5 cursor-pointer shrink-0 select-none">
                      <input
                        type="checkbox"
                        checked={allowOppositeGenderServices}
                        onChange={(e) =>
                          setAllowOppositeGenderServices(e.target.checked)
                        }
                        className="h-3.5 w-3.5 rounded border-border text-primary focus:ring-primary/25 cursor-pointer"
                      />
                      <span className="text-[10px] font-semibold text-muted-foreground hover:text-foreground">
                        Show all genders
                      </span>
                    </label>
                  </div>
                )}

              {/* Category Pills Filter */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1.5 scrollbar-none text-xs">
                <button
                  type="button"
                  onClick={() => setSelectedCategoryId("all")}
                  className={`px-3 py-1 rounded-full text-xs font-semibold transition-all whitespace-nowrap cursor-pointer shrink-0 ${
                    selectedCategoryId === "all"
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : "bg-muted/70 text-muted-foreground hover:text-foreground"
                  }`}
                >
                  All ({genderEligibleServices.length})
                </button>
                {categories.map((cat) => {
                  const eligibleCatCount =
                    categoryEligibleCountMap.get(cat.id) || 0;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSelectedCategoryId(cat.id)}
                      className={`px-3 py-1 rounded-full text-xs font-semibold transition-all whitespace-nowrap cursor-pointer shrink-0 ${
                        selectedCategoryId === cat.id
                          ? "bg-primary text-primary-foreground shadow-xs"
                          : "bg-muted/70 text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {cat.name} ({eligibleCatCount})
                    </button>
                  );
                })}
              </div>

              {/* Service Items List */}
              <div className="max-h-60 overflow-y-auto space-y-1 pr-1 scrollbar-thin">
                {filteredServices.length > 0 ? (
                  filteredServices.map((service) => {
                    const retail =
                      service.basePrice ?? service.pricing?.basePrice ?? 0;
                    return (
                      <button
                        key={service.id}
                        type="button"
                        onClick={() => handleSelectService(service.id)}
                        className="w-full flex items-center justify-between p-3 rounded-xl hover:bg-primary/10 hover:border-primary/20 border border-transparent transition-colors text-left cursor-pointer group gap-3"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-xs text-foreground group-hover:text-primary transition-colors">
                              {service.name}
                            </span>
                            {service.code && (
                              <span className="text-[10px] text-muted-foreground bg-muted px-1.5 py-0.5 rounded font-mono">
                                {service.code}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2.5 text-xs text-muted-foreground mt-0.5">
                            <span className="flex items-center gap-1">
                              <Clock className="h-3 w-3" />
                              {service.duration} mins
                            </span>
                            {service.gender && (
                              <span
                                className={`text-[10px] px-1.5 py-0.5 rounded font-semibold capitalize ${
                                  service.gender === "unisex"
                                    ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                    : service.gender === "female"
                                      ? "bg-pink-500/10 text-pink-600 dark:text-pink-400"
                                      : "bg-blue-500/10 text-blue-600 dark:text-blue-400"
                                }`}
                              >
                                {service.gender}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0">
                          <span className="font-extrabold text-xs text-foreground">
                            {formatCurrency(retail)}
                          </span>
                          <span className="h-7 w-7 rounded-lg bg-primary/15 text-primary flex items-center justify-center group-hover:bg-primary group-hover:text-primary-foreground transition-all">
                            <Plus className="h-4 w-4" />
                          </span>
                        </div>
                      </button>
                    );
                  })
                ) : (
                  <div className="p-4 text-center text-xs text-muted-foreground">
                    {activeServices.length === 0
                      ? "No services configured in system."
                      : "No services match your search or all have been added."}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Configured Entitlements List */}
        {currentDisplayedEntitlements.length > 0 ? (
          <div className="space-y-2.5 pt-1">
            {currentDisplayedEntitlements.map((entItem, index) => {
              const safeServiceId = resolveServiceId(entItem.serviceId, index);
              const matchedService = serviceMap.get(safeServiceId);
              const unitRetail =
                matchedService?.basePrice ??
                matchedService?.pricing?.basePrice ??
                0;
              const currentQty = entItem.quantity ?? 1;
              const lineTotal = unitRetail * (currentQty || 0);

              return (
                <div
                  key={`${safeServiceId}-${index}`}
                  className="flex flex-col sm:flex-row sm:items-center justify-between p-3.5 rounded-2xl bg-background border border-border/80 shadow-2xs hover:border-primary/40 transition-colors gap-3.5"
                >
                  <div className="flex flex-col min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-xs sm:text-sm text-foreground">
                        {matchedService?.name || safeServiceId}
                      </span>
                      {matchedService?.code && (
                        <span className="text-[10px] text-muted-foreground bg-muted px-2 py-0.5 rounded font-mono font-medium">
                          {matchedService.code}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span>
                        Retail: {formatCurrency(unitRetail)} / session
                      </span>
                      {unitRetail > 0 && currentQty > 1 && (
                        <span className="text-xs font-semibold text-primary">
                          ({formatCurrency(lineTotal)} total value)
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3.5 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-border/50">
                    <div className="flex items-center gap-2">
                      <label
                        htmlFor={`entitlement-qty-${index}`}
                        className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider"
                      >
                        Sessions:
                      </label>
                      <Input
                        id={`entitlement-qty-${index}`}
                        type="number"
                        min="1"
                        step="1"
                        disabled={isLoading}
                        className="h-8.5 w-20 text-xs px-2 text-center font-extrabold text-primary border-primary/30 rounded-lg"
                        value={currentQty}
                        onChange={(e) =>
                          handleQuantityChange(
                            safeServiceId,
                            index,
                            Number(e.target.value),
                          )
                        }
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRemoveService(safeServiceId, index)}
                      className="text-muted-foreground hover:text-destructive hover:bg-destructive/10 p-2 rounded-xl cursor-pointer transition-colors"
                      title="Remove Entitlement"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="p-5 rounded-2xl border border-dashed border-border/80 bg-background/50 text-center space-y-1">
            <p className="text-xs font-medium text-muted-foreground">
              {isMultiMemberMode && activeMemberTab
                ? `No service entitlements added yet for this member. Select services using the search picker above.`
                : `No service entitlements added yet. Use the search picker above to include services in this package.`}
            </p>
          </div>
        )}

        {memberValidationError && (
          <p className="text-xs text-destructive flex items-center gap-1.5 font-medium">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {memberValidationError}
          </p>
        )}

        {errors.entitlements && !memberValidationError && (
          <p className="text-xs text-destructive flex items-center gap-1.5 font-medium">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {errors.entitlements.message}
          </p>
        )}
      </div>

      {/* 5. PRICING & VALUE COMPARISON CARD */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Customer Agreed Sale Price Input */}
        <div className="space-y-2.5 p-4.5 rounded-2xl border border-border/80 bg-background shadow-2xs flex flex-col justify-between">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <span>Customer Sale Price</span>
                <span className="text-destructive">*</span>
              </label>
              <span className="text-[10px] font-medium text-muted-foreground bg-muted px-2 py-0.5 rounded-md">
                Agreed billable amount
              </span>
            </div>

            <div className="relative mt-1">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground font-bold text-xs select-none">
                INR
              </span>
              <Input
                type="number"
                min="0.01"
                step="0.01"
                placeholder="0.00"
                disabled={isLoading}
                {...register("price", { valueAsNumber: true })}
                className="h-11 pl-12 text-sm font-bold text-foreground rounded-xl"
              />
            </div>
            {errors.price && (
              <p className="text-xs text-destructive mt-1 font-medium">
                {errors.price.message}
              </p>
            )}
          </div>
          <p className="text-[11px] text-muted-foreground leading-relaxed">
            Subscriptions are staged without auto-billing so you can combine
            them into a multi-item cart in the Sales Workspace or generate an
            invoice on demand.
          </p>
        </div>

        {/* Customer Value Breakdown Card */}
        <div className="p-4.5 rounded-2xl border border-emerald-500/25 bg-emerald-500/5 flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
              <TrendingUp className="h-4 w-4 shrink-0" />
              <span>Customer Value Breakdown</span>
            </span>
            {financialSummary.savingsPercent > 0 && (
              <Badge
                variant="success"
                className="ml-auto text-[10px] font-extrabold px-2.5 py-0.5 whitespace-nowrap"
              >
                {financialSummary.savingsPercent}% OFF
              </Badge>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4 text-xs">
            <div>
              <span className="text-xs text-muted-foreground block font-medium">
                Total Retail Worth:
              </span>
              <span className="font-bold text-foreground text-base">
                {formatCurrency(financialSummary.totalRetailValue)}
              </span>
            </div>
            <div>
              <span className="text-xs text-muted-foreground block font-medium">
                Customer Saves:
              </span>
              <span className="font-extrabold text-emerald-600 dark:text-emerald-400 text-base">
                {formatCurrency(financialSummary.customerSavings)}
              </span>
            </div>
          </div>

          <Controller
            control={control}
            name="soldByStaffId"
            render={({ field }) => (
              <StaffAttributionSelect
                branchId={effectiveBranchId}
                label="Subscription seller"
                value={field.value}
                onChange={field.onChange}
                disabled={isLoading}
              />
            )}
          />

          <div className="text-[11px] text-muted-foreground flex items-center gap-1.5 pt-2 border-t border-emerald-500/15">
            <ShieldCheck className="h-4 w-4 text-emerald-500 shrink-0" />
            <span>Prepaid credits valid across designated branches</span>
          </div>
        </div>
      </div>

      {/* 6. PERMITTED BRANCHES (MULTI-BRANCH AVAILABILITY) */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
            <Building2 className="h-3.5 w-3.5 text-primary" />
            <span>Permitted Redemption Branches</span>
          </label>
          <span className="text-[11px] text-muted-foreground font-medium">
            {watchedPermittedBranches.length === 0
              ? "All Branches (Default)"
              : `${watchedPermittedBranches.length} branch(es) allowed`}
          </span>
        </div>

        <div className="flex flex-wrap gap-2 p-3 rounded-2xl border border-border/80 bg-background">
          <button
            type="button"
            onClick={() =>
              setValue("permittedBranchIds", [], { shouldValidate: true })
            }
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
              watchedPermittedBranches.length === 0
                ? "bg-primary text-primary-foreground shadow-xs"
                : "bg-muted text-muted-foreground hover:text-foreground"
            }`}
          >
            <Building2 className="h-3.5 w-3.5" /> All Branches
          </button>

          {availableBranches.map((branch) => {
            const isSelected = watchedPermittedBranches.includes(branch.id);
            return (
              <button
                key={branch.id}
                type="button"
                onClick={() => toggleBranch(branch.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  isSelected
                    ? "bg-primary/20 text-primary border border-primary/40 shadow-xs"
                    : "bg-muted/60 text-muted-foreground hover:text-foreground border border-transparent"
                }`}
              >
                {branch.name}
              </button>
            );
          })}
        </div>
        <p className="text-xs text-muted-foreground">
          Leave on &ldquo;All Branches&rdquo; to allow customer redemptions
          anywhere across the franchise.
        </p>
      </div>

      {/* 7. VALIDITY SCHEDULE */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-2xl border border-border/80 bg-background shadow-2xs">
        <div className="space-y-1.5">
          <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
            <Calendar className="h-3.5 w-3.5 text-primary" />
            <span>
              Start Date <span className="text-destructive">*</span>
            </span>
          </label>
          <Input
            type="date"
            disabled={isLoading}
            {...register("startDate")}
            className="h-10 text-xs rounded-xl"
          />
          {errors.startDate && (
            <p className="text-xs text-destructive font-medium">
              {errors.startDate.message}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
            <Calendar className="h-3.5 w-3.5 text-primary" />
            <span>
              End Date <span className="text-destructive">*</span>
            </span>
          </label>
          <Input
            type="date"
            disabled={isLoading}
            {...register("endDate")}
            className="h-10 text-xs rounded-xl"
          />
          {errors.endDate && (
            <p className="text-xs text-destructive font-medium">
              {errors.endDate.message}
            </p>
          )}
        </div>
      </div>

      {/* 8. NOTES & TERMS */}
      <div className="space-y-1.5">
        <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
          Customer Notes & Agreement Terms (Optional)
        </label>
        <Textarea
          placeholder="Special terms, customized exceptions, or customer preferences..."
          rows={2}
          disabled={isLoading}
          {...register("notes")}
          className="text-xs resize-none rounded-xl"
        />
      </div>

      {/* 9. MODAL ACTIONS FOOTER */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-5 border-t border-border">
        <div className="text-xs text-muted-foreground text-center sm:text-left">
          {((isMultiMemberMode && beneficiaryCustomerIds.length > 0) ||
            currentDisplayedEntitlements.length > 0) &&
          financialSummary.numericSalePrice > 0 ? (
            <span>
              Total Billable:{" "}
              <strong className="text-foreground text-sm font-extrabold">
                {formatCurrency(financialSummary.numericSalePrice)}
              </strong>
            </span>
          ) : (
            <span>Configure subscription details to issue package</span>
          )}
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            disabled={isLoading}
            className="h-10 px-5 text-xs cursor-pointer rounded-xl font-semibold"
          >
            Cancel
          </Button>
          <Button
            type="submit"
            size="sm"
            disabled={isLoading || !effectiveBranchId}
            className="h-10 px-6 text-xs cursor-pointer gap-2 rounded-xl font-bold bg-primary text-primary-foreground shadow-sm hover:opacity-95"
            title={
              !effectiveBranchId
                ? "Select an active branch to sell subscriptions"
                : undefined
            }
          >
            {isLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Layers className="h-4 w-4" />
            )}
            Sell Subscription
          </Button>
        </div>
      </div>
    </form>
  );
}
