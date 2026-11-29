import React, { lazy, Suspense } from "react";
import {
  createHashHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
} from "@tanstack/react-router";
import { AppLayout } from "@/components/layout/AppLayout";
import { DashboardPage } from "@/pages/DashboardPage";
import { LoginPage } from "@/pages/LoginPage";
import { SignupPage } from "@/pages/SignupPage";
import { ClaimProfilePage } from "@/pages/ClaimProfilePage";
import { EmployeesPage } from "@/pages/EmployeesPage";
import { EmployeeDetailPage } from "@/pages/EmployeeDetailPage";
import { PermissionsPage } from "@/pages/PermissionsPage";
import { HospitalQueuePage } from "@/pages/HospitalQueuePage";
import { AuditLogsPage } from "@/pages/AuditLogsPage";
import { PrivacyPage } from "@/pages/PrivacyPage";
import { SettingsPage } from "@/pages/SettingsPage";
import { SuperAdminPage } from "@/pages/SuperAdminPage";

// Route-level code splitting for Emergency View & ID Card Studio
const LazyEmergencyView = lazy(() =>
  import("@/pages/EmergencyViewPage").then((m) => ({ default: m.EmergencyViewPage })),
);
const LazyIdCardStudio = lazy(() =>
  import("@/pages/IdCardStudioPage").then((m) => ({ default: m.IdCardStudioPage })),
);

const rootRoute = createRootRoute({
  component: () => (
    <AppLayout>
      <Outlet />
    </AppLayout>
  ),
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: DashboardPage,
});

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/login",
  component: LoginPage,
});

const signupRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/signup",
  component: SignupPage,
});

const claimRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/claim",
  component: ClaimProfilePage,
});

const employeesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/employees",
  component: EmployeesPage,
});

const employeeDetailRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/employees/$id",
  component: EmployeeDetailPage,
});

const permissionsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/permissions",
  component: PermissionsPage,
});

const cardsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/cards",
  component: () => (
    <Suspense
      fallback={<div className="p-8 text-center text-slate-400">Loading ID Card Studio...</div>}
    >
      <LazyIdCardStudio />
    </Suspense>
  ),
});

const hospitalRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/hospital",
  component: HospitalQueuePage,
});

const auditRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/audit",
  component: AuditLogsPage,
});

const privacyRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/privacy",
  component: PrivacyPage,
});

const settingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/settings",
  component: SettingsPage,
});

const adminAccessRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/admin-access",
  component: SuperAdminPage,
});

const emergencyRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/e/$token",
  component: () => (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6 text-sm">
          Loading Emergency Medical ID...
        </div>
      }
    >
      <LazyEmergencyView />
    </Suspense>
  ),
});

const routeTree = rootRoute.addChildren([
  indexRoute,
  loginRoute,
  signupRoute,
  claimRoute,
  employeesRoute,
  employeeDetailRoute,
  permissionsRoute,
  cardsRoute,
  hospitalRoute,
  auditRoute,
  privacyRoute,
  settingsRoute,
  adminAccessRoute,
  emergencyRoute,
]);

export const hashHistory = createHashHistory();

export const router = createRouter({
  routeTree,
  history: hashHistory,
  basepath: import.meta.env.VITE_BASE || undefined,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
