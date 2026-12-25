// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { createAccess } from "@eolent/core";
import { AccessProvider } from "@eolent/core/react";
import { I18nProvider, ToastProvider, createTranslator, shellMessages } from "@eolent/shell";
import type { ReactNode } from "react";
import type { FiscalCzClient } from "./api.ts";
import { FiscalCzClientProvider, SalesPage, fiscalCzMessages, pokOf } from "./index.ts";

afterEach(cleanup);

/** Names the PRD requirement a test proves (see fiscal-cz.test.tsx): the hub's requirements check reads the two literals of the call. */
function tag(...parts: readonly ["requirement", string]): void {
  expect(parts[0]).toBe("requirement");
}

interface Call {
  readonly method: string;
  readonly path: string;
  readonly options: Record<string, unknown> | undefined;
}

const sale = (overrides: Record<string, unknown> = {}) => ({
  id: "11111111-1111-4111-8111-111111111111",
  taxpayerId: "22222222-2222-4222-8222-222222222222",
  environment: "production",
  source: "payments",
  paymentId: null,
  invoiceId: null,
  eicPopl: "CZ00000019",
  idJednotky: 11,
  idPokl: "POS1",
  poradCis: "2026-0001",
  datTrzby: "2026-12-10T09:00:00Z",
  celkTrzba: 1234.5,
  state: "acknowledged",
  rejectionReason: null,
  attempts: 1,
  nextAttemptAt: "2026-12-10T09:00:00Z",
  pok: "aaaaaaaa-bbbbbbbb-cccccccc-dddddddd-eeeeeeee-01",
  late: false,
  overdue: false,
  playground: false,
  warnings: [],
  lastErrorCode: null,
  lastErrorText: null,
  lastTransactionId: null,
  createdAt: "2026-12-10T09:00:01Z",
  updatedAt: "2026-12-10T09:00:02Z",
  version: "v1",
  ...overrides,
});

const attempt = (number: number, overrides: Record<string, unknown> = {}) => ({
  number,
  uuidZpravy: `aaaaaaaa-0000-4000-8000-00000000000${String(number)}`,
  prvniZaslani: number === 1,
  startedAt: "2026-12-10T09:00:01Z",
  outcome: "acknowledged",
  errorCode: null,
  transactionId: null,
  signedRequest: null,
  answer: null,
  ...overrides,
});

const detail = (overrides: Record<string, unknown> = {}, attempts: unknown[] = [attempt(1)]) => ({
  ...sale(overrides),
  attemptList: attempts,
});

/** A client that answers from a table of `METHOD path` to a function, and records every call. */
function fakeClient(answers: Record<string, (options: Record<string, unknown> | undefined) => unknown>): {
  client: FiscalCzClient;
  calls: Call[];
} {
  const calls: Call[] = [];
  const on =
    (method: string) =>
    (path: string, options?: Record<string, unknown>): Promise<unknown> => {
      calls.push({ method, path, options });
      const answer = answers[`${method} ${path}`];
      return answer === undefined
        ? Promise.reject(new Error(`unexpected ${method} ${path}`))
        : Promise.resolve(answer(options));
    };
  return { client: { get: on("GET"), post: on("POST") } as unknown as FiscalCzClient, calls };
}

function Wrapper(props: {
  readonly client: FiscalCzClient;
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
      <ToastProvider>
        <AccessProvider
          access={createAccess({ tenantId: "t", permissions: props.permissions, features: {} })}
        >
          <FiscalCzClientProvider client={props.client}>{props.children}</FiscalCzClientProvider>
        </AccessProvider>
      </ToastProvider>
    </I18nProvider>
  );
}

const read = "FiscalCz.Sales.Read";
const resend = "FiscalCz.Sales.Resend";
const manage = "FiscalCz.Settings.Manage";
const one = "11111111-1111-4111-8111-111111111111";
const two = "33333333-3333-4333-8333-333333333333";

async function openSale(number: string): Promise<HTMLElement> {
  fireEvent.click(await screen.findByRole("link", { name: number }));
  return screen.findByRole("region", { name: new RegExp(number) });
}

describe("the POK of a sale", () => {
  // T9
  it("is shown for a production sale and never for a playground one", () => {
    tag("requirement", "T9");
    expect(pokOf({ pok: "x-01", playground: false })).toBe("x-01");
    expect(pokOf({ pok: "x-ff", playground: true })).toBeUndefined();
    expect(pokOf({ pok: null, playground: false })).toBeUndefined();
    expect(pokOf({ pok: "", playground: false })).toBeUndefined();
  });
});

describe("the sales list", () => {
  it("lists the sales with state, marks and POK, newest first, asking the API for 25 at a time", async () => {
    tag("requirement", "A1");
    const { client, calls } = fakeClient({
      "GET /api/v1/fiscal-cz/sales": () => ({
        items: [
          sale(),
          sale({
            id: two,
            poradCis: "2026-0002",
            state: "rejected",
            pok: null,
            late: true,
            lastErrorCode: 4,
          }),
        ],
        nextCursor: null,
      }),
    });
    render(
      <Wrapper client={client} permissions={[read]}>
        <SalesPage />
      </Wrapper>,
    );
    const first = (await screen.findByRole("link", { name: "2026-0001" })).closest("tr") as HTMLElement;
    expect(within(first).getByText("Acknowledged")).toBeTruthy();
    expect(within(first).getByText("aaaaaaaa-bbbbbbbb-cccccccc-dddddddd-eeeeeeee-01")).toBeTruthy();
    expect(within(first).getByText("CZ00000019")).toBeTruthy();
    const second = screen.getByRole("link", { name: "2026-0002" }).closest("tr") as HTMLElement;
    expect(within(second).getByText("Rejected")).toBeTruthy();
    expect(within(second).getByText("Late")).toBeTruthy();
    expect(calls[0]?.options).toMatchObject({ query: { limit: 25 } });
    // Without the right to manage the settings the taxpayers are not read, so there is no filter on them.
    expect(calls.some((call) => call.path === "/api/v1/fiscal-cz/taxpayers")).toBe(false);
  });

  it("offers a filter on the taxpayer to a caller who may read the taxpayers", async () => {
    tag("requirement", "A1");
    const { client, calls } = fakeClient({
      "GET /api/v1/fiscal-cz/sales": () => ({ items: [sale()], nextCursor: null }),
      "GET /api/v1/fiscal-cz/taxpayers": () => ({
        items: [{ id: "22222222-2222-4222-8222-222222222222", eicPopl: "CZ00000019" }],
        nextCursor: null,
      }),
    });
    render(
      <Wrapper client={client} permissions={[read, manage]}>
        <SalesPage />
      </Wrapper>,
    );
    await screen.findByRole("link", { name: "2026-0001" });
    await waitFor(() => {
      expect(calls.some((call) => call.path === "/api/v1/fiscal-cz/taxpayers")).toBe(true);
    });
  });

  // T9
  it("shows a playground sale with its mark and without its code", async () => {
    tag("requirement", "T9");
    const { client } = fakeClient({
      "GET /api/v1/fiscal-cz/sales": () => ({
        items: [
          sale({
            playground: true,
            environment: "playground",
            pok: "ffffffff-ffffffff-ffffffff-ffffffff-ffffffff-ff",
          }),
        ],
        nextCursor: null,
      }),
    });
    render(
      <Wrapper client={client} permissions={[read]}>
        <SalesPage />
      </Wrapper>,
    );
    const row = (await screen.findByRole("link", { name: "2026-0001" })).closest("tr") as HTMLElement;
    expect(within(row).getByText("Playground")).toBeTruthy();
    expect(screen.queryByText(/ffffffff/)).toBeNull();
  });
});

describe("the open sale", () => {
  it("shows the values, the attempts with their message uuids and which was the first", async () => {
    tag("requirement", "A1");
    const { client, calls } = fakeClient({
      "GET /api/v1/fiscal-cz/sales": () => ({ items: [sale()], nextCursor: null }),
      "GET /api/v1/fiscal-cz/sales/{saleId}": () =>
        detail({ warnings: [6] }, [
          attempt(1, { outcome: "retryWait", errorCode: -1 }),
          attempt(2, { startedAt: "2026-12-10T09:02:00Z" }),
        ]),
    });
    render(
      <Wrapper client={client} permissions={[read]}>
        <SalesPage />
      </Wrapper>,
    );
    const region = await openSale("2026-0001");
    expect(await within(region).findByText("aaaaaaaa-0000-4000-8000-000000000002")).toBeTruthy();
    expect(within(region).getByText("aaaaaaaa-0000-4000-8000-000000000001")).toBeTruthy();
    expect(within(region).getByText("aaaaaaaa-bbbbbbbb-cccccccc-dddddddd-eeeeeeee-01")).toBeTruthy();
    expect(within(region).getByText("6")).toBeTruthy();
    expect(calls.find((call) => call.path === "/api/v1/fiscal-cz/sales/{saleId}")?.options).toMatchObject({
      path: { saleId: one },
    });
    // No right to resend, and nothing to resend: no button.
    expect(within(region).queryByRole("button", { name: "Resend" })).toBeNull();
  });

  // T9
  it("marks a playground sale as a test result and shows no POK for it", async () => {
    tag("requirement", "T9");
    const { client } = fakeClient({
      "GET /api/v1/fiscal-cz/sales": () => ({ items: [sale({ playground: true })], nextCursor: null }),
      "GET /api/v1/fiscal-cz/sales/{saleId}": () =>
        detail({
          playground: true,
          environment: "playground",
          pok: "ffffffff-ffffffff-ffffffff-ffffffff-ffffffff-ff",
        }),
    });
    render(
      <Wrapper client={client} permissions={[read]}>
        <SalesPage />
      </Wrapper>,
    );
    const region = await openSale("2026-0001");
    expect(await within(region).findByText(/not a valid POK/)).toBeTruthy();
    expect(within(region).getAllByText("Playground").length).toBeGreaterThan(0);
    expect(screen.queryByText(/ffffffff/)).toBeNull();
  });

  // A2
  it("resends a rejected sale with one request, and only for who may", async () => {
    tag("requirement", "A2");
    const { client, calls } = fakeClient({
      "GET /api/v1/fiscal-cz/sales": () => ({
        items: [sale({ state: "rejected", pok: null, lastErrorCode: 4 })],
        nextCursor: null,
      }),
      "GET /api/v1/fiscal-cz/sales/{saleId}": () =>
        detail({ state: "rejected", pok: null, lastErrorCode: 4, lastErrorText: "Bad signature" }),
      "POST /api/v1/fiscal-cz/sales/{saleId}/resend": () => sale({ state: "pending" }),
    });
    render(
      <Wrapper client={client} permissions={[read, resend]}>
        <SalesPage />
      </Wrapper>,
    );
    const region = await openSale("2026-0001");
    expect(await within(region).findByText("Bad signature")).toBeTruthy();
    const button = within(region).getByRole("button", { name: "Resend" });
    fireEvent.click(button);
    fireEvent.click(button);
    await waitFor(() => {
      expect(calls.filter((call) => call.method === "POST")).toHaveLength(1);
    });
    expect(calls.find((call) => call.method === "POST")?.options).toMatchObject({ path: { saleId: one } });
  });

  // A2
  it("offers no resend without the permission, and says why a sale rejected before it had its values cannot be resent", async () => {
    tag("requirement", "A2");
    const rejected = {
      state: "rejected",
      pok: null,
      idJednotky: null,
      idPokl: null,
      poradCis: "2026-0009",
      celkTrzba: null,
      datTrzby: null,
    };
    const { client } = fakeClient({
      "GET /api/v1/fiscal-cz/sales": () => ({ items: [sale(rejected)], nextCursor: null }),
      "GET /api/v1/fiscal-cz/sales/{saleId}": () => detail(rejected),
    });
    const first = render(
      <Wrapper client={client} permissions={[read]}>
        <SalesPage />
      </Wrapper>,
    );
    const region = await openSale("2026-0009");
    expect(await within(region).findByText(/cannot be resent/)).toBeTruthy();
    expect(within(region).queryByRole("button", { name: "Resend" })).toBeNull();
    first.unmount();
    // With the permission the button is still not offered for a sale that has no values.
    render(
      <Wrapper client={client} permissions={[read, resend]}>
        <SalesPage />
      </Wrapper>,
    );
    const again = await openSale("2026-0009");
    expect(await within(again).findByText(/cannot be resent/)).toBeTruthy();
    expect(within(again).queryByRole("button", { name: "Resend" })).toBeNull();
  });
});
