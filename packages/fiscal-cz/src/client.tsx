import { createContext, use } from "react";
import type { ReactNode } from "react";
import type { FiscalCzClient } from "./api.ts";

const ClientContext = createContext<FiscalCzClient | undefined>(undefined);

/** Thrown when a screen of the module is used without its client: a wiring mistake, never "no data". */
export class MissingClientError extends Error {
  constructor() {
    super("The Fiscal registration screens need a FiscalCzClientProvider above them.");
    this.name = "MissingClientError";
  }
}

/** Gives the screens of the module the client of the backend (`createFiscalCzClient`). */
export function FiscalCzClientProvider(props: {
  readonly client: FiscalCzClient;
  readonly children?: ReactNode;
}): ReactNode {
  return <ClientContext value={props.client}>{props.children}</ClientContext>;
}

/** The client of the nearest provider. */
export function useClient(): FiscalCzClient {
  const client = use(ClientContext);
  if (client === undefined) {
    throw new MissingClientError();
  }
  return client;
}
