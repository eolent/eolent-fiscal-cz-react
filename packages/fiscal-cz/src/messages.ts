/** The texts of the Fiscal registration screens, by culture; every key starts with `fiscal-cz.` (register them with `createMessageCatalog().register("fiscal-cz", fiscalCzMessages)`). */
export const fiscalCzMessages: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  en: {
    "fiscal-cz.menu.sales": "Registered sales",
    "fiscal-cz.menu.taxpayers": "Fiscal taxpayers",
    "fiscal-cz.sales.title": "Registered sales",
    "fiscal-cz.taxpayers.title": "Fiscal taxpayers",
    "fiscal-cz.notBuilt": "This screen is not built yet.",
  },
  cs: {
    "fiscal-cz.menu.sales": "Registrované tržby",
    "fiscal-cz.menu.taxpayers": "Poplatníci evidence tržeb",
    "fiscal-cz.sales.title": "Registrované tržby",
    "fiscal-cz.taxpayers.title": "Poplatníci evidence tržeb",
    "fiscal-cz.notBuilt": "Tato obrazovka zatím není hotová.",
  },
};
