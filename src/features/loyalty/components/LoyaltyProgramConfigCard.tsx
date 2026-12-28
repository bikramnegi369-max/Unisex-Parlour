"use client";

import React from "react";
import { Controller, useForm, useWatch, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import {
  Settings,
  CheckCircle2,
  ShieldAlert,
  Sparkles,
  Gift,
  ToggleRight,
  RotateCcw,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { hasPermission } from "@/lib/permissions";
import { useLoyaltyProgram } from "../hooks/useLoyaltyQueries";
import { useUpdateLoyaltyProgram } from "../hooks/useLoyaltyMutations";
import {
  loyaltyProgramConfigSchema,
  type LoyaltyProgramConfigFormValues,
} from "../schemas/loyalty.schema";

export function LoyaltyProgramConfigCard() {
  const { user } = useAuth();
  const canConfigure = hasPermission(user, "loyalty.configure");

  const { data: config, isLoading, isError, refetch } = useLoyaltyProgram();
  const updateMutation = useUpdateLoyaltyProgram();

  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting, isDirty },
    reset,
  } = useForm<LoyaltyProgramConfigFormValues>({
    resolver: zodResolver(
      loyaltyProgramConfigSchema,
    ) as unknown as Resolver<LoyaltyProgramConfigFormValues>,
    defaultValues: {
      isEnabled: true,
      earnThresholdAmount: 100,
      earnPointsPerUnit: 1,
      redemptionRate: 1,
      minRedemptionPoints: 20,
      maxRedemptionPercentage: 20,
      earnOnSubscriptions: false,
      earnOnMembershipPurchases: true,
      maxPointsPerInvoice: null,
    },
    values: config
      ? {
          isEnabled: config.isEnabled,
          earnThresholdAmount: config.earnThresholdAmount,
          earnPointsPerUnit: config.earnPointsPerUnit,
          redemptionRate: config.redemptionRate,
          minRedemptionPoints: config.minRedemptionPoints,
          maxRedemptionPercentage: config.maxRedemptionPercentage,
          earnOnSubscriptions: config.earnOnSubscriptions ?? false,
          earnOnMembershipPurchases: config.earnOnMembershipPurchases ?? true,
          maxPointsPerInvoice: config.maxPointsPerInvoice ?? null,
        }
      : undefined,
  });

  const [
    isEnabled,
    maxPointsPerInvoice,
    earnThresholdAmount,
    earnPointsPerUnit,
    redemptionRate,
  ] = useWatch({
    control,
    name: [
      "isEnabled",
      "maxPointsPerInvoice",
      "earnThresholdAmount",
      "earnPointsPerUnit",
      "redemptionRate",
    ],
  });

  const onSubmit = async (values: LoyaltyProgramConfigFormValues) => {
    if (!canConfigure) {
      toast.error(
        "You do not have permission to modify loyalty program settings.",
      );
      return;
    }

    try {
      await updateMutation.mutateAsync({
        isEnabled: values.isEnabled,
        earnThresholdAmount: values.earnThresholdAmount,
        earnPointsPerUnit: values.earnPointsPerUnit,
        redemptionRate: values.redemptionRate,
        minRedemptionPoints: values.minRedemptionPoints,
        maxRedemptionPercentage: values.maxRedemptionPercentage,
        earnOnSubscriptions: values.earnOnSubscriptions,
        earnOnMembershipPurchases: values.earnOnMembershipPurchases,
        maxPointsPerInvoice: values.maxPointsPerInvoice,
      });
      toast.success("Loyalty program configuration updated successfully.");
      reset(values);
    } catch (err: unknown) {
      const axiosError = err as {
        response?: { data?: { message?: string } };
        message?: string;
      };
      const msg =
        axiosError.response?.data?.message ||
        axiosError.message ||
        "Failed to update loyalty program configuration.";
      toast.error(msg);
    }
  };

  if (isLoading) {
    return (
      <div className="p-6 bg-card border border-border/80 rounded-2xl animate-pulse space-y-4">
        <div className="h-6 w-48 bg-muted rounded" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-10 bg-muted rounded" />
          ))}
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="p-6 bg-card border border-border/80 rounded-2xl text-center space-y-3">
        <p className="text-xs text-muted-foreground">
          Unable to load loyalty program configuration or program has not been
          initialized.
        </p>
        <Button
          size="sm"
          variant="outline"
          onClick={() => refetch()}
          className="text-xs"
        >
          Retry
        </Button>
      </div>
    );
  }

  return (
    <div className="bg-card border border-border/80 rounded-2xl shadow-2xs overflow-hidden">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 px-6 py-4 bg-muted/20">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-primary/10 text-primary rounded-xl shrink-0">
            <Settings className="h-4.5 w-4.5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm font-bold text-foreground">
                Points Earning &amp; Redemption Rules
              </h2>
              <Badge
                variant={isEnabled ? "success" : "muted"}
                className="text-[10px] font-semibold"
              >
                {isEnabled ? "Active" : "Disabled"}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              Configure how customers earn loyalty points on bills and how those
              points can be redeemed at checkout.
            </p>
          </div>
        </div>

        {!canConfigure && (
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground bg-muted/60 border border-border/60 px-2.5 py-1 rounded-lg">
            <ShieldAlert className="h-3.5 w-3.5 text-amber-500" />
            <span>Read-Only</span>
          </div>
        )}
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="p-6 space-y-6">
        {/* Master Status Card */}
        <div
          className={`flex items-center justify-between gap-4 rounded-xl border p-4 transition-colors ${
            isEnabled
              ? "border-primary/25 bg-primary/5"
              : "border-border/80 bg-muted/20"
          }`}
        >
          <div className="flex items-start gap-3 min-w-0">
            <div
              className={`p-2 rounded-lg shrink-0 ${
                isEnabled
                  ? "bg-primary/15 text-primary"
                  : "bg-muted text-muted-foreground"
              }`}
            >
              <ToggleRight className="h-4 w-4" />
            </div>
            <div className="space-y-0.5">
              <label
                htmlFor="isEnabled"
                className="text-sm font-semibold text-foreground cursor-pointer"
              >
                Enable Loyalty Program
              </label>
              <p className="text-xs text-muted-foreground">
                Master switch for the organization. When disabled, no new points
                are awarded or redeemed at checkout.
              </p>
            </div>
          </div>

          <Controller
            control={control}
            name="isEnabled"
            render={({ field }) => (
              <Switch
                id="isEnabled"
                checked={Boolean(field.value)}
                onCheckedChange={field.onChange}
                disabled={!canConfigure}
                aria-label="Enable Loyalty Program"
              />
            )}
          />
        </div>

        {/* Plain-English Live Example Banner */}
        <div className="p-4 bg-muted/25 border border-border/70 rounded-xl text-xs space-y-1.5">
          <span className="font-bold text-foreground flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-primary" />
            How Points Work (Live Example)
          </span>
          <p className="text-muted-foreground leading-relaxed">
            For every{" "}
            <strong className="text-foreground tabular-nums">
              ₹{Number(earnThresholdAmount) || 100}
            </strong>{" "}
            of eligible spend, the customer earns{" "}
            <strong className="text-primary tabular-nums">
              {Number(earnPointsPerUnit) || 1} point
              {(Number(earnPointsPerUnit) || 1) === 1 ? "" : "s"}
            </strong>
            . Partial amounts are rounded down (e.g., spending{" "}
            <strong className="text-foreground tabular-nums">
              ₹{(Number(earnThresholdAmount) || 100) * 3 + 50}
            </strong>{" "}
            earns{" "}
            <strong className="text-primary tabular-nums">
              {(Number(earnPointsPerUnit) || 1) * 3} points
            </strong>
            ). Each point is worth{" "}
            <strong className="text-foreground tabular-nums">
              ₹{Number(redemptionRate) || 1}
            </strong>{" "}
            off future bills.
          </p>
          <p className="text-[11px] text-muted-foreground">
            Note: Subscription-covered portions do not earn loyalty points.
          </p>
        </div>

        {/* Section 1: Earning Rules */}
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-3.5 w-3.5 text-primary" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Earning Rules
            </h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {/* Earning Threshold */}
            <div className="space-y-1.5">
              <label
                htmlFor="earnThresholdAmount"
                className="text-xs font-semibold text-foreground"
              >
                Earning Threshold (₹ Spend Unit)
              </label>
              <Input
                id="earnThresholdAmount"
                type="number"
                step="1"
                min="1"
                disabled={!canConfigure}
                {...register("earnThresholdAmount")}
                className="text-xs"
              />
              {errors.earnThresholdAmount && (
                <p className="text-[10px] text-destructive">
                  {errors.earnThresholdAmount.message}
                </p>
              )}
              <p className="text-[11px] text-muted-foreground">
                Default: ₹100 eligible spend
              </p>
            </div>

            {/* Points Per Unit */}
            <div className="space-y-1.5">
              <label
                htmlFor="earnPointsPerUnit"
                className="text-xs font-semibold text-foreground"
              >
                Points Awarded Per Unit
              </label>
              <Input
                id="earnPointsPerUnit"
                type="number"
                step="1"
                min="0"
                disabled={!canConfigure}
                {...register("earnPointsPerUnit")}
                className="text-xs"
              />
              {errors.earnPointsPerUnit && (
                <p className="text-[10px] text-destructive">
                  {errors.earnPointsPerUnit.message}
                </p>
              )}
              <p className="text-[11px] text-muted-foreground">
                Default: 1 point per threshold
              </p>
            </div>

            {/* Max Points Per Invoice */}
            <div className="space-y-1.5">
              <label
                htmlFor="maxPointsPerInvoice"
                className="text-xs font-semibold text-foreground"
              >
                Max Points Per Invoice
              </label>
              <Input
                id="maxPointsPerInvoice"
                type="number"
                min="0"
                step="1"
                placeholder="Unlimited"
                disabled={!canConfigure}
                {...register("maxPointsPerInvoice")}
                className="text-xs"
              />
              {errors.maxPointsPerInvoice && (
                <p className="text-[10px] text-destructive">
                  {errors.maxPointsPerInvoice.message}
                </p>
              )}
              <p className="text-[11px] text-muted-foreground">
                Current cap:{" "}
                <span className="font-semibold text-primary">
                  {maxPointsPerInvoice === null ||
                  maxPointsPerInvoice === undefined ||
                  maxPointsPerInvoice === ("" as unknown as number)
                    ? "Unlimited"
                    : `${maxPointsPerInvoice} pts`}
                </span>
              </p>
            </div>
          </div>
        </div>

        {/* Section 2: Redemption Rules */}
        <div className="space-y-3 pt-4 border-t border-border/60">
          <div className="flex items-center gap-2">
            <Gift className="h-3.5 w-3.5 text-primary" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Redemption Rules
            </h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {/* Redemption Rate (₹ per point) */}
            <div className="space-y-1.5">
              <label
                htmlFor="redemptionRate"
                className="text-xs font-semibold text-foreground"
              >
                Redemption Rate (₹ Value / Pt)
              </label>
              <Input
                id="redemptionRate"
                type="number"
                step="any"
                min="0.01"
                disabled={!canConfigure}
                {...register("redemptionRate")}
                className="text-xs"
              />
              {errors.redemptionRate && (
                <p className="text-[10px] text-destructive">
                  {errors.redemptionRate.message}
                </p>
              )}
              <p className="text-[11px] text-muted-foreground">
                Default: ₹1.00 per point
              </p>
            </div>

            {/* Min Points to Redeem */}
            <div className="space-y-1.5">
              <label
                htmlFor="minRedemptionPoints"
                className="text-xs font-semibold text-foreground"
              >
                Min Redemption Points
              </label>
              <Input
                id="minRedemptionPoints"
                type="number"
                min="1"
                step="1"
                disabled={!canConfigure}
                {...register("minRedemptionPoints")}
                className="text-xs"
              />
              {errors.minRedemptionPoints && (
                <p className="text-[10px] text-destructive">
                  {errors.minRedemptionPoints.message}
                </p>
              )}
              <p className="text-[11px] text-muted-foreground">
                Default: 20 points minimum
              </p>
            </div>

            {/* Max Redemption Percentage */}
            <div className="space-y-1.5">
              <label
                htmlFor="maxRedemptionPercentage"
                className="text-xs font-semibold text-foreground"
              >
                Max Redemption Percentage (%)
              </label>
              <Input
                id="maxRedemptionPercentage"
                type="number"
                min="1"
                max="100"
                disabled={!canConfigure}
                {...register("maxRedemptionPercentage")}
                className="text-xs"
              />
              {errors.maxRedemptionPercentage && (
                <p className="text-[10px] text-destructive">
                  {errors.maxRedemptionPercentage.message}
                </p>
              )}
              <p className="text-[11px] text-muted-foreground">
                Default: 20% max bill coverage
              </p>
            </div>
          </div>
        </div>

        {/* Section 3: Eligibility Toggles */}
        <div className="space-y-3 pt-4 border-t border-border/60">
          <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Purchase Eligibility
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="flex items-center justify-between gap-4 rounded-xl border border-border/70 bg-background p-4">
              <div className="space-y-0.5 min-w-0">
                <label
                  htmlFor="earnOnSubscriptions"
                  className="text-xs font-semibold text-foreground cursor-pointer"
                >
                  Earn on Subscriptions
                </label>
                <p className="text-[11px] text-muted-foreground">
                  Include subscription purchases in loyalty points earning.
                </p>
              </div>
              <Controller
                control={control}
                name="earnOnSubscriptions"
                render={({ field }) => (
                  <Switch
                    id="earnOnSubscriptions"
                    checked={Boolean(field.value)}
                    onCheckedChange={field.onChange}
                    disabled={!canConfigure}
                    aria-label="Earn on Subscriptions"
                  />
                )}
              />
            </div>

            <div className="flex items-center justify-between gap-4 rounded-xl border border-border/70 bg-background p-4">
              <div className="space-y-0.5 min-w-0">
                <label
                  htmlFor="earnOnMembershipPurchases"
                  className="text-xs font-semibold text-foreground cursor-pointer"
                >
                  Earn on Membership Purchases
                </label>
                <p className="text-[11px] text-muted-foreground">
                  Include membership plan purchases in loyalty points earning.
                </p>
              </div>
              <Controller
                control={control}
                name="earnOnMembershipPurchases"
                render={({ field }) => (
                  <Switch
                    id="earnOnMembershipPurchases"
                    checked={Boolean(field.value)}
                    onCheckedChange={field.onChange}
                    disabled={!canConfigure}
                    aria-label="Earn on Membership Purchases"
                  />
                )}
              />
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        {canConfigure && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-border/60">
            <p className="text-xs text-muted-foreground">
              {isDirty
                ? "You have unsaved changes to your loyalty rules."
                : "All loyalty settings are up to date."}
            </p>
            <div className="flex items-center gap-2">
              {isDirty && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => reset()}
                  disabled={isSubmitting || updateMutation.isPending}
                  className="text-xs gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Discard
                </Button>
              )}
              <Button
                type="submit"
                size="sm"
                disabled={isSubmitting || updateMutation.isPending || !isDirty}
                className="text-xs font-semibold gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {isSubmitting || updateMutation.isPending
                  ? "Saving..."
                  : "Save Settings"}
              </Button>
            </div>
          </div>
        )}
      </form>
    </div>
  );
}
