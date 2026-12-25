// @vitest-environment jsdom
import { cleanup } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { createAccess, createModuleRegistry } from "@eolent/core";
import { fiscalCzModule } from "./index.ts";

afterEach(cleanup);

/**
 * Names the PRD requirement a test proves. It does nothing at run time: the hub's `scripts/requirements-check.mjs` reads the two string literals of the call, and recognises nothing else
 * (a requirement id in a test title is not a tag). CI runs the check against the hub's PRD, so a tag of an id the PRD does not have fails.
 */
function tag(...parts: readonly ["requirement", string]): void {
  expect(parts[0]).toBe("requirement");
}

describe("the module", () => {
  it("shows the sales route and menu entry only to who may read sales", () => {
    tag("requirement", "A1");
    const registry = createModuleRegistry();
    registry.register(fiscalCzModule());
    const reader = createAccess({ tenantId: "t", permissions: ["FiscalCz.Sales.Read"], features: {} });
    expect(registry.routes(reader).map((route) => route.path)).toEqual([
      "/fiscal-cz/sales",
      "/fiscal-cz/sales/:id",
    ]);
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
    expect(registry.routes(manager).map((route) => route.path)).toEqual([
      "/fiscal-cz/taxpayers",
      "/fiscal-cz/taxpayers/:id",
    ]);
    expect(registry.menu(manager).map((item) => item.label)).toEqual(["fiscal-cz.menu.taxpayers"]);
  });
});
