import type { ReactNode } from "react";
import { useT } from "@eolent/shell";
import { EmptyState, Page } from "@eolent/ui";

/** The registered sales of the tenant (PRD A1). Not built yet: the screen is a title and a notice until its pull request. */
export function SalesPage(): ReactNode {
  const t = useT();
  return (
    <Page title={t("fiscal-cz.sales.title")}>
      <EmptyState>{t("fiscal-cz.notBuilt")}</EmptyState>
    </Page>
  );
}

/** The taxpayers, their units, points of sale and certificates (PRD A4, C1 to C3). Not built yet: the screen is a title and a notice until its pull request. */
export function TaxpayersPage(): ReactNode {
  const t = useT();
  return (
    <Page title={t("fiscal-cz.taxpayers.title")}>
      <EmptyState>{t("fiscal-cz.notBuilt")}</EmptyState>
    </Page>
  );
}
