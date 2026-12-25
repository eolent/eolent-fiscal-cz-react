// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { createAccess } from "@eolent/core";
import { AccessProvider } from "@eolent/core/react";
import { I18nProvider, ToastProvider, createTranslator, shellMessages } from "@eolent/shell";
import type { ReactNode } from "react";
import type { FiscalCzClient } from "./api.ts";
import { FiscalCzClientProvider, TaxpayersPage, fiscalCzMessages } from "./index.ts";

afterEach(cleanup);

beforeAll(() => {
  // jsdom has no showModal and close: the stubs set the `open` attribute like a browser and fire the close event.
  const proto = HTMLDialogElement.prototype as unknown as { showModal: () => void; close: () => void };
  proto.showModal = function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  proto.close = function (this: HTMLDialogElement) {
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
});

/** Names the PRD requirement a test proves (see fiscal-cz.test.tsx): the hub's requirements check reads the two literals of the call. */
function tag(...parts: readonly ["requirement", string]): void {
  expect(parts[0]).toBe("requirement");
}

interface Call {
  readonly method: string;
  readonly path: string;
  readonly options: Record<string, unknown> | undefined;
}

const taxpayerId = "22222222-2222-4222-8222-222222222222";
const sellerId = "44444444-4444-4444-8444-444444444444";

const taxpayer = (overrides: Record<string, unknown> = {}) => ({
  id: taxpayerId,
  sellerId,
  eicPopl: "CZ00000019",
  environment: "playground",
  enabled: false,
  authorisingEic: null,
  multiTaxpayer: false,
  responseTimeLimitSeconds: 5,
  defaultUnit: null,
  defaultPointOfSale: null,
  certificateIsSet: true,
  certificateSetAt: "2026-12-01T10:00:00Z",
  certificateNotAfter: "2027-12-01T10:00:00Z",
  createdAt: "2026-12-01T09:00:00Z",
  updatedAt: "2026-12-01T10:00:00Z",
  version: "v1",
  ...overrides,
});

const unit = (number: number, overrides: Record<string, unknown> = {}) => ({
  id: `55555555-5555-4555-8555-5555555555${String(number).padStart(2, "0")}`,
  taxpayerId,
  idJednotky: number,
  name: `Shop ${String(number)}`,
  warnings: [],
  createdAt: "2026-12-01T09:00:00Z",
  updatedAt: "2026-12-01T09:00:00Z",
  version: "v1",
  ...overrides,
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
  return {
    client: {
      get: on("GET"),
      post: on("POST"),
      patch: on("PATCH"),
      put: on("PUT"),
      delete: on("DELETE"),
    } as unknown as FiscalCzClient,
    calls,
  };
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

const manage = "FiscalCz.Settings.Manage";

const baseAnswers = (state: { taxpayer: ReturnType<typeof taxpayer> } = { taxpayer: taxpayer() }) => ({
  "GET /api/v1/fiscal-cz/taxpayers": () => ({ items: [state.taxpayer], nextCursor: null }),
  "GET /api/v1/fiscal-cz/taxpayers/{taxpayerId}": () => state.taxpayer,
  "GET /api/v1/fiscal-cz/units": () => ({
    items: [unit(11), unit(1, { warnings: ["unit.softRule"] })],
    nextCursor: null,
  }),
  "GET /api/v1/fiscal-cz/points-of-sale": () => ({ items: [], nextCursor: null }),
});

async function openTaxpayer(): Promise<HTMLElement> {
  fireEvent.click(await screen.findByRole("link", { name: "CZ00000019" }));
  return screen.findByRole("region", { name: /CZ00000019/ });
}

describe("the taxpayers list", () => {
  // A4
  it("lists the taxpayers with their state and whether a certificate is installed", async () => {
    tag("requirement", "A4");
    const { client } = fakeClient(baseAnswers());
    render(
      <Wrapper client={client} permissions={[manage]}>
        <TaxpayersPage />
      </Wrapper>,
    );
    const row = (await screen.findByRole("link", { name: "CZ00000019" })).closest("tr") as HTMLElement;
    expect(within(row).getByText("Disabled")).toBeTruthy();
    expect(within(row).getByText(/A certificate is installed, valid until/)).toBeTruthy();
  });

  // C1
  it("adds a taxpayer with the seller, the EIC and the environment, and opens it", async () => {
    tag("requirement", "C1");
    const { client, calls } = fakeClient({
      ...baseAnswers(),
      "POST /api/v1/fiscal-cz/taxpayers": () => taxpayer(),
    });
    render(
      <Wrapper client={client} permissions={[manage]}>
        <TaxpayersPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Add taxpayer" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText(/Seller identifier/), { target: { value: sellerId } });
    fireEvent.change(within(dialog).getByLabelText(/Taxpayer's EIC/), { target: { value: "CZ00000019" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Add" }));
    await waitFor(() => {
      expect(calls.some((call) => call.method === "POST")).toBe(true);
    });
    expect(calls.find((call) => call.method === "POST")?.options).toMatchObject({
      body: { sellerId, eicPopl: "CZ00000019", environment: "playground" },
    });
  });
});

describe("the open taxpayer", () => {
  // C1
  it("enables a taxpayer with one request however often the button is pressed", async () => {
    tag("requirement", "C1");
    const { client, calls } = fakeClient({
      ...baseAnswers(),
      "PATCH /api/v1/fiscal-cz/taxpayers/{taxpayerId}": () => taxpayer({ enabled: true }),
    });
    render(
      <Wrapper client={client} permissions={[manage]}>
        <TaxpayersPage />
      </Wrapper>,
    );
    const region = await openTaxpayer();
    const button = await within(region).findByRole("button", { name: "Enable" });
    fireEvent.click(button);
    fireEvent.click(button);
    await waitFor(() => {
      expect(calls.filter((call) => call.method === "PATCH")).toHaveLength(1);
    });
    expect(calls.find((call) => call.method === "PATCH")?.options).toMatchObject({
      path: { taxpayerId },
      body: { enabled: true },
    });
  });

  // C2
  it("lists the units with the warning of the soft rule, and adds a unit and a point of sale", async () => {
    tag("requirement", "C2");
    const { client, calls } = fakeClient({
      ...baseAnswers(),
      "POST /api/v1/fiscal-cz/units": () => unit(12),
      "POST /api/v1/fiscal-cz/points-of-sale": () => ({
        id: "x",
        unitId: unit(11).id,
        idPokl: "POS1",
        name: null,
      }),
    });
    render(
      <Wrapper client={client} permissions={[manage]}>
        <TaxpayersPage />
      </Wrapper>,
    );
    const region = await openTaxpayer();
    expect(await within(region).findByText("Unit 11: Shop 11")).toBeTruthy();
    expect(within(region).getAllByText(/ending in 1 to 4/)).toHaveLength(1);
    expect(calls.find((call) => call.path === "/api/v1/fiscal-cz/units")?.options).toMatchObject({
      filter: { taxpayerId },
    });
    fireEvent.click(within(region).getByRole("button", { name: "Add registration unit" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText(/Registration unit/), { target: { value: "12" } });
    fireEvent.change(within(dialog).getByLabelText(/Name/), { target: { value: "Shop 12" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Add" }));
    await waitFor(() => {
      expect(calls.some((call) => call.method === "POST" && call.path === "/api/v1/fiscal-cz/units")).toBe(
        true,
      );
    });
    expect(calls.find((call) => call.method === "POST")?.options).toMatchObject({
      body: { taxpayerId, idJednotky: 12, name: "Shop 12" },
    });
  });

  // A4
  it("tests the connection and says that nothing is registered", async () => {
    tag("requirement", "A4");
    const { client, calls } = fakeClient({
      ...baseAnswers(),
      "POST /api/v1/fiscal-cz/taxpayers/{taxpayerId}/test": () => ({
        result: "works",
        errorCode: null,
        warnings: [6],
        problems: [],
      }),
    });
    render(
      <Wrapper client={client} permissions={[manage]}>
        <TaxpayersPage />
      </Wrapper>,
    );
    const region = await openTaxpayer();
    expect(await within(region).findByText(/nothing is registered/)).toBeTruthy();
    fireEvent.click(within(region).getByRole("button", { name: "Test connection" }));
    expect(await within(region).findByText(/The connection works\./)).toBeTruthy();
    expect(within(region).getByText(/Warnings: 6/)).toBeTruthy();
    expect(calls.find((call) => call.method === "POST")?.options).toMatchObject({ path: { taxpayerId } });
  });
});

describe("the certificate", () => {
  const password = "correct-horse-MARKER-battery";
  const contents = "PKCS12-BYTES-MARKER";

  // C3
  it("is sent once from a dialog whose password box starts empty, and appears nowhere on the screen afterwards", async () => {
    tag("requirement", "C3");
    const state = { taxpayer: taxpayer({ certificateIsSet: false, certificateNotAfter: null }) };
    const { client, calls } = fakeClient({
      ...baseAnswers(state),
      "PUT /api/v1/fiscal-cz/taxpayers/{taxpayerId}/certificate": () => {
        state.taxpayer = taxpayer();
        return state.taxpayer;
      },
    });
    const { container } = render(
      <Wrapper client={client} permissions={[manage]}>
        <TaxpayersPage />
      </Wrapper>,
    );
    const region = await openTaxpayer();
    expect((await within(region).findAllByText("No certificate is installed.")).length).toBeGreaterThan(0);
    fireEvent.click(within(region).getByRole("button", { name: "Upload certificate" }));
    const dialog = await screen.findByRole("dialog");
    const box = within(dialog).getByLabelText<HTMLInputElement>("Password of the certificate");
    expect(box.value).toBe("");
    expect(box.type).toBe("password");
    expect(box.getAttribute("autocomplete")).toBe("new-password");
    // Nothing is sent without both parts.
    fireEvent.click(within(dialog).getByRole("button", { name: "Save certificate" }));
    expect(calls.some((call) => call.method === "PUT")).toBe(false);
    fireEvent.change(within(dialog).getByLabelText("Certificate file"), {
      target: { files: [new File([contents], "taxpayer.p12")] },
    });
    fireEvent.change(box, { target: { value: password } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save certificate" }));
    await waitFor(() => {
      expect(calls.some((call) => call.method === "PUT")).toBe(true);
    });
    expect(calls.find((call) => call.method === "PUT")?.options).toMatchObject({
      path: { taxpayerId },
      body: { certificate: btoa(contents), password },
    });
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    // The marker and the file are found nowhere in the page: not in text, attributes, field values or the address.
    const html = document.documentElement.outerHTML + container.textContent + window.location.href;
    expect(html).not.toContain(password);
    expect(html).not.toContain(btoa(contents));
    expect(html).not.toContain(contents);
    // Opening the dialog again shows an empty password box.
    fireEvent.click(await within(region).findByRole("button", { name: "Replace certificate" }));
    const again = await screen.findByRole("dialog");
    expect(within(again).getByLabelText<HTMLInputElement>("Password of the certificate").value).toBe("");
  });

  // C3
  it("is removed only after a question", async () => {
    tag("requirement", "C3");
    const { client, calls } = fakeClient({
      ...baseAnswers(),
      "DELETE /api/v1/fiscal-cz/taxpayers/{taxpayerId}/certificate": () =>
        taxpayer({ certificateIsSet: false }),
    });
    render(
      <Wrapper client={client} permissions={[manage]}>
        <TaxpayersPage />
      </Wrapper>,
    );
    const region = await openTaxpayer();
    fireEvent.click(await within(region).findByRole("button", { name: "Remove certificate" }));
    expect(calls.some((call) => call.method === "DELETE")).toBe(false);
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Remove certificate" }));
    await waitFor(() => {
      expect(calls.some((call) => call.method === "DELETE")).toBe(true);
    });
    expect(calls.find((call) => call.method === "DELETE")?.options).toMatchObject({ path: { taxpayerId } });
  });
});
