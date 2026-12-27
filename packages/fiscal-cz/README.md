# @eolent/fiscal-cz

The screens of the Fiscal registration module of [Eolent](https://github.com/eolent/eolent): the registration of contact payments with the Czech tax authority (EET 2.0), its sales, taxpayers, units, points of sale and certificates. An add-on module, released together with the .NET module [eolent-fiscal-cz-dotnet](https://github.com/eolent/eolent-fiscal-cz-dotnet) and with the same version.

Not released yet, the sales screen (list, filters, the open sale with its attempts, _Resend_) and the taxpayers screens (taxpayers, certificate, connection test, units and points of sale) are there, and so is the direct registration form (_Register a sale_ on the sales page and "+ Create" in the shell: one `Idempotency-Key` per intention, the answer held for up to ten seconds, a playground acknowledgement shown without a POK) (the order is in the hub's plan `docs/plans/fiscal-cz-react.md`). The backend needs the module `Eolent.FiscalCz`, which runs as a sidecar.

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
catalog.register("fiscal-cz", { ...fiscalCzLanguages, fiscalCzMessages, ...fiscalCzLanguages });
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
- `TaxpayersPage` (function): The taxpayers (PRD A4, C1 to C3): the list, a form to add one, and the open taxpayer with its fields, _Enable_ and _Disable_, its certificate (write-only: the screen says only whether one is installed and until when), _Test connection_ (registers nothing) and its registration units and points of sale.
- `fiscalCzLanguages` (value): The other languages of the Fiscal registration screens, one lazy file each (German, Spanish, French, Italian, Brazilian Portuguese, Polish, Dutch, Slovak, Japanese, Simplified Chinese; machine drafts, unreviewed): register with `catalog.register("fiscal-cz", { ...fiscalCzMessages, ...fiscalCzLanguages })` and the catalog loads a language when the person chooses it. Needs `@eolent/shell` 0.2.0-alpha.16 or later.
- `fiscalCzMessages` (value): The texts of the screens, by culture; every key starts with `fiscal-cz.`.
- `fiscalCzModule` (function): The frontend module: the routes `/fiscal-cz/sales` and `/fiscal-cz/taxpayers` and their menu entries.
- `SaleResponse` (type): A sale as the API shows it.
- `SaleDetailResponse` (type): A sale with its attempts.
- `SaleAttemptResponse` (type): One attempt of a sale.
- `UnitResponse` (type): A registration unit as the API shows it.
- `PointOfSaleResponse` (type): A point of sale as the API shows it.
- `ConnectionTestResponse` (type): What the authority said to a connection test.
- `RegisteredSaleResponse` (type): The answer to a direct registration: the sale's id, its state, its POK when the acknowledgement arrived in time, whether it is late and whether the playground answered.
- `TaxpayerResponse` (type): A taxpayer as the API shows it; the certificate is never in it.

Source and documentation: https://github.com/eolent/eolent-fiscal-cz-react. Licence: Apache-2.0.
