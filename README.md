# eolent-fiscal-cz-react

The React screens of the **Fiscal registration (EET 2.0, Czech Republic)** add-on module of [Eolent](https://github.com/eolent/eolent): one npm package, [`@eolent/fiscal-cz`](packages/fiscal-cz/README.md). The backend is [eolent-fiscal-cz-dotnet](https://github.com/eolent/eolent-fiscal-cz-dotnet); the specification is the hub's `docs/prd/fiscal-cz.md`. Not released yet; it will be released with the backend and the kit's version (hub ADR 0024). The scope and the order of the work are in the hub's plan `docs/plans/fiscal-cz-react.md`; see the [CHANGELOG](packages/fiscal-cz/CHANGELOG.md).

```bash
pnpm install
pnpm check            # typecheck, lint, format check, generated API types, tests
```

Licence: Apache-2.0.
