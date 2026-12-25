# @eolent/fiscal-cz

## Unreleased

### Added

- The package, with the typed client of the backend module (`createFiscalCzClient`), generated from the golden OpenAPI description of eolent-fiscal-cz-dotnet.
- The frontend module `fiscalCzModule` with the routes `/fiscal-cz/sales` and `/fiscal-cz/taxpayers` and their menu entries, the permissions of the backend (`FiscalCz.Sales.Read`, `FiscalCz.Settings.Manage`), and the texts in English and Czech. The screens follow the hub plan `docs/plans/fiscal-cz-react.md`.
- The sales screen (PRD A1, A2, T9): the list with filters on the taxpayer, the state and the date; the open sale with its values and attempts; _Resend_ for a rejected sale to a caller with `FiscalCz.Sales.Resend`, not offered for a sale rejected before it had its values; the _Playground_ mark and no POK for a sale the test system acknowledged. The route `/fiscal-cz/sales/:id` opens a sale.
- The taxpayers screens (PRD A4, C1 to C3): the list and a form to add a taxpayer; the open taxpayer (`/fiscal-cz/taxpayers/:id`) with its editable settings, _Enable_ and _Disable_; its certificate, write-only (the screen says only whether one is installed and until when; the file and the password are typed in a dialog that is gone when it closes, never kept or shown); _Test connection_, which registers nothing; and its registration units and points of sale, with the warning of the authority's soft rule on a unit number.
