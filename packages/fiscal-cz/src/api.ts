import { createClientFor } from "@eolent/api-client";
import type { ClientOf, ClientOptions } from "@eolent/api-client";
import type { FilterableProperties } from "./generated/filterable.ts";
import type { SortableProperties } from "./generated/sortable.ts";
import type { components, operations, paths } from "./generated/schema.ts";

/** The client of a backend with the Fiscal registration module: typed from `openapi/fiscal-cz.v1.json`, the golden description of eolent-fiscal-cz-dotnet at the same version. */
export type FiscalCzClient = ClientOf<paths, FilterableProperties, SortableProperties>;

/** Creates the client of a backend with the Fiscal registration module; the options are those of `createClient` of `@eolent/api-client`. */
export function createFiscalCzClient(options: ClientOptions): FiscalCzClient {
  return createClientFor<paths, FilterableProperties, SortableProperties>(options);
}

export type {
  components as FiscalCzComponents,
  FilterableProperties as FiscalCzFilterableProperties,
  SortableProperties as FiscalCzSortableProperties,
  operations as FiscalCzOperations,
  paths as FiscalCzPaths,
};
