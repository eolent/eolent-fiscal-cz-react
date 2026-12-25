// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { createAccess, createModuleRegistry } from "@eolent/core";
import { AccessProvider } from "@eolent/core/react";
import { I18nProvider, createTranslator, shellMessages } from "@eolent/shell";
import type { ReactNode } from "react";
import type { FiscalCzClient } from "./api.ts";
import {
  FiscalCzClientProvider,
  SalesPage,
  TaxpayersPage,
  fiscalCzMessages,
  fiscalCzModule,
} from "./index.ts";

afterEach(cleanup);

/**
 * Names the PRD requirement a test proves. It does nothing at run time: the hub's `scripts/requirements-check.mjs` reads the two string literals of the call, and recognises nothing else
 * (a requirement id in a test title is not a tag). CI runs the check against the hub's PRD, so a tag of an id the PRD does not have fails.
 */
function tag(...parts: readonly ["requirement", string]): void {
  expect(parts[0]).toBe("requirement");
}

function Wrapper(props: {
  readonly permissions: readonly string[];
  readonly children: ReactNode;
}): ReactNode {
  const translator = createTranslator({
    culture: "en",
    messages: fiscalCzMessages.en ?? {},
    fallback: shellMessages,
  });
  return (
    <I18nProvider translator={translator}>
      <AccessProvider access={createAccess({ tenantId: "t", permissions: props.permissions, features: {} })}>
        <FiscalCzClientProvider client={{} as unknown as FiscalCzClient}>
          {props.children}
        </FiscalCzClientProvider>
      </AccessProvider>
    </I18nProvider>
  );
}

describe("the module", () => {
  it("shows the sales route and menu entry only to who may read sales", () => {
    tag("requirement", "A1");
    const registry = createModuleRegistry();
    registry.register(fiscalCzModule());
    const reader = createAccess({ tenantId: "t", permissions: ["FiscalCz.Sales.Read"], features: {} });
    expect(registry.routes(reader).map((route) => route.path)).toEqual(["/fiscal-cz/sales"]);
    expect(registry.menu(reader).map((item) => item.label)).toEqual(["fiscal-cz.menu.sales"]);
    const none = createAccess({ tenantId: "t", permissions: [], features: {} });
    expect(registry.routes(none)).toEqual([]);
    expect(registry.menu(none)).toEqual([]);
  });

  it("shows the taxpayers route and menu entry only to who may manage the settings", () => {
    tag("requirement", "A4");
    const registry = createModuleRegistry();
    registry.register(fiscalCzModule());
    const manager = createAccess({ tenantId: "t", permissions: ["FiscalCz.Settings.Manage"], features: {} });
    expect(registry.routes(manager).map((route) => route.path)).toEqual(["/fiscal-cz/taxpayers"]);
    expect(registry.menu(manager).map((item) => item.label)).toEqual(["fiscal-cz.menu.taxpayers"]);
  });
});

describe("the pages", () => {
  it("draw their titles until the screens are built", () => {
    render(
      <Wrapper permissions={[]}>
        <SalesPage />
        <TaxpayersPage />
      </Wrapper>,
    );
    expect(screen.getAllByText("Registered sales").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Fiscal taxpayers").length).toBeGreaterThan(0);
    expect(screen.getAllByText("This screen is not built yet.")).toHaveLength(2);
  });
});
