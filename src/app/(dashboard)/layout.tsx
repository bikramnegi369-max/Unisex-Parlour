"use client";

import React from "react";
import Sidebar from "@/components/layout/Sidebar";
import Header from "@/components/layout/Header";
import Breadcrumbs from "@/components/layout/Breadcrumbs";
import AuthGuard from "@/components/layout/AuthGuard";
import RoutePermissionGuard from "@/components/layout/RoutePermissionGuard";
import ErrorBoundary from "@/components/errors/ErrorBoundary";
import { useAppDispatch, useAppSelector } from "@/hooks/store";
import { setSidebarOpen, setTheme } from "@/store/slices/uiSlice";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useBranches } from "@/features/branches/hooks/useBranches";
import { useRegionalFormatters } from "@/features/settings/hooks/useRegionalFormatters";
import { usePathname } from "next/navigation";

function DashboardShell({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const pathname = usePathname();
  const dispatch = useAppDispatch();
  const isMobileOpen = useAppSelector((state) => state.ui.sidebarOpen);
  const theme = useAppSelector((state) => state.ui.theme);
  const isMobile = useMediaQuery("(max-width: 767px)");

  // Full-bleed viewport routes (such as POS / Unified Sales Workspace) manage their own internal scrolling & panes
  const isFullBleedWorkspace = pathname?.startsWith("/billing/sales");

  // Initialize branch context — fetches user's branches and populates Redux
  useBranches();
  // Sync regional formatting defaults (currency, locale) from EffectiveSettings
  useRegionalFormatters();

  // Sync theme with DOM
  React.useEffect(() => {
    const savedTheme = localStorage.getItem("theme") as "light" | "dark" | null;
    if (savedTheme) {
      dispatch(setTheme(savedTheme));
    } else if (window.matchMedia("(prefers-color-scheme: dark)").matches) {
      dispatch(setTheme("dark"));
    }
  }, [dispatch]);

  React.useEffect(() => {
    const root = window.document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
  }, [theme]);

  return (
    <div className="flex h-screen overflow-hidden bg-background text-foreground font-sans">
      {/* Desktop Sidebar (visible on md+) */}
      <div className="hidden md:block h-full shrink-0">
        <Sidebar />
      </div>

      {/* Mobile Drawer Overlay Sidebar */}
      {isMobile && isMobileOpen && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm transition-opacity"
            onClick={() => dispatch(setSidebarOpen(false))}
          />

          {/* Drawer Menu */}
          <div className="relative flex flex-col w-64 max-w-xs bg-sidebar border-r border-sidebar-border shadow-xl z-50">
            {/* Sidebar content */}
            <div className="h-full overflow-y-auto">
              <Sidebar onClose={() => dispatch(setSidebarOpen(false))} />
            </div>
          </div>
        </div>
      )}

      {/* Main Panel Content Area */}
      <div className="flex flex-col flex-1 min-w-0 overflow-hidden">
        {/* Header */}
        <Header />

        {/* Dynamic Route Content (RBAC enforced inside shell so Sidebar & Header stay accessible) */}
        <main
          className={`flex-1 relative z-0 ${
            isFullBleedWorkspace
              ? "overflow-hidden p-0 bg-background"
              : "overflow-y-auto p-4 bg-slate-50/20 dark:bg-slate-900/10"
          }`}
        >
          <RoutePermissionGuard>
            <ErrorBoundary
              boundaryName="DashboardContent"
              variant="shell"
              resetKeys={[pathname]}
            >
              {isFullBleedWorkspace ? (
                <div className="h-full w-full overflow-hidden flex flex-col">
                  {children}
                </div>
              ) : (
                <div className="max-w-7xl mx-auto flex flex-col min-h-full">
                  <Breadcrumbs />
                  <div className="flex-1 pb-8">{children}</div>
                </div>
              )}
            </ErrorBoundary>
          </RoutePermissionGuard>
        </main>
      </div>
    </div>
  );
}

export default function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <AuthGuard>
      <DashboardShell>{children}</DashboardShell>
    </AuthGuard>
  );
}
