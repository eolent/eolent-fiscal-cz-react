import type { ComponentType } from "react";
import type { ModuleRegistration } from "@eolent/core";
import { TaxpayersPage } from "./taxpayers.tsx";
import { SalesPage } from "./sales.tsx";

/**
 * The frontend module of the Fiscal registration (EET 2.0): the sales at `/fiscal-cz/sales` and the taxpayers at `/fiscal-cz/taxpayers`, with the permissions of the backend manifest (`FiscalCz.*`). Register it with
 * `registry.register(fiscalCzModule())`, give the shell a `FiscalCzClientProvider`, and register `fiscalCzMessages` in the message catalog.
 */
export function fiscalCzModule(): ModuleRegistration<ComponentType> {
  return {
    name: "FiscalCz",
    routes: [
      {
        id: "fiscalCz.sales",
        path: "/fiscal-cz/sales",
        component: SalesPage,
        permission: "FiscalCz.Sales.Read",
      },
      {
        id: "fiscalCz.sale",
        path: "/fiscal-cz/sales/:id",
        component: SalesPage,
        permission: "FiscalCz.Sales.Read",
      },
      {
        id: "fiscalCz.taxpayers",
        path: "/fiscal-cz/taxpayers",
        component: TaxpayersPage,
        permission: "FiscalCz.Settings.Manage",
      },
      {
        id: "fiscalCz.taxpayer",
        path: "/fiscal-cz/taxpayers/:id",
        component: TaxpayersPage,
        permission: "FiscalCz.Settings.Manage",
      },
    ],
    create: [
      {
        id: "fiscalCz.create.sale",
        label: "fiscal-cz.create.sale",
        route: "fiscalCz.sales",
        permission: "FiscalCz.Sales.Register",
      },
    ],
    menu: [
      {
        id: "fiscalCz.menu.sales",
        label: "fiscal-cz.menu.sales",
        route: "fiscalCz.sales",
        order: 35,
        group: "sales",
        permission: "FiscalCz.Sales.Read",
      },
      {
        id: "fiscalCz.menu.taxpayers",
        label: "fiscal-cz.menu.taxpayers",
        route: "fiscalCz.taxpayers",
        order: 36,
        group: "administration",
        permission: "FiscalCz.Settings.Manage",
      },
    ],
  };
}
