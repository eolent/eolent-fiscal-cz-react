# @eolent/fiscal-cz

The screens of the Fiscal registration module of [Eolent](https://github.com/eolent/eolent): the registration of contact payments with the Czech tax authority (EET 2.0), its sales, taxpayers, units, points of sale and certificates. An add-on module, released together with the .NET module [eolent-fiscal-cz-dotnet](https://github.com/eolent/eolent-fiscal-cz-dotnet) and with the same version.

Not released yet, and only partly built: the sales screen is there (list, filters, the open sale with its attempts, _Resend_); the taxpayers page shows a title and a notice until its screen is built (the order is in the hub's plan `docs/plans/fiscal-cz-react.md`). The backend needs the module `Eolent.FiscalCz`, which runs as a sidecar.

## How it appears in an application

```tsx
import {
  createFiscalCzClient,
  FiscalCzClientProvider,
  fiscalCzMessages,
  fiscalCzModule,
} from "@eolent/fiscal-cz";

const fiscalCzClient = createFiscalCzClient(options); // the options of createClient of @eolent/api-client
registry.register(fiscalCzModule());
catalog.register("fiscal-cz", fiscalCzMessages);
// around the <Shell>:
// <FiscalCzClientProvider client={fiscalCzClient}>
```

- The menu gets _Registered sales_ in the sales group (`FiscalCz.Sales.Read`) and _Fiscal taxpayers_ in the administration group (`FiscalCz.Settings.Manage`).

## API

### `@eolent/fiscal-cz`

- `createFiscalCzClient` (function): Creates the client of a backend with the Fiscal registration module; the options are those of `createClient` of `@eolent/api-client`.
- `FiscalCzClient` (type): The client of a backend with the Fiscal registration module.
- `FiscalCzComponents` (type): The schemas of the module's OpenAPI description.
- `FiscalCzFilterableProperties` (type): The properties each list operation can be filtered by.
- `FiscalCzSortableProperties` (type): The properties each list operation can be sorted by.
- `FiscalCzOperations` (type): The operations of the description.
- `FiscalCzPaths` (type): The paths of the description.
- `FiscalCzClientProvider` (function): Gives the screens of the module the client of the backend.
- `MissingClientError` (class): Thrown when a screen of the module is used without its client.
- `useClient` (function): The client of the nearest provider.
- `SalesPage` (function): The registered sales of the tenant (PRD A1), newest first, with filters on the taxpayer, the state and the date in the address; the open sale shows its values, its attempts and _Resend_ for a rejected one (A2). A sale the playground acknowledged shows a _Playground_ mark and no POK (T9).
- `pokOf` (function): The POK of a sale as text, or `undefined` when it has none or the playground acknowledged it (T9).
- `TaxpayersPage` (function): The taxpayers, their units, points of sale and certificates (not built yet: a title and a notice).
- `fiscalCzMessages` (value): The texts of the screens, by culture; every key starts with `fiscal-cz.`.
- `fiscalCzModule` (function): The frontend module: the routes `/fiscal-cz/sales` and `/fiscal-cz/taxpayers` and their menu entries.
- `SaleResponse` (type): A sale as the API shows it.
- `SaleDetailResponse` (type): A sale with its attempts.
- `SaleAttemptResponse` (type): One attempt of a sale.
- `TaxpayerResponse` (type): A taxpayer as the API shows it; the certificate is never in it.

Source and documentation: https://github.com/eolent/eolent-fiscal-cz-react. Licence: Apache-2.0.
