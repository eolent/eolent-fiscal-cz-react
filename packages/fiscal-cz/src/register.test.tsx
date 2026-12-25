// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { createAccess } from "@eolent/core";
import { AccessProvider } from "@eolent/core/react";
import { I18nProvider, ToastProvider, createTranslator, shellMessages } from "@eolent/shell";
import type { ReactNode } from "react";
import type { FiscalCzClient } from "./api.ts";
import { FiscalCzClientProvider, SalesPage, fiscalCzMessages } from "./index.ts";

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

const taxpayerRow = {
  id: taxpayerId,
  eicPopl: "CZ00000019",
  environment: "playground",
  enabled: true,
};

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

const register = "FiscalCz.Sales.Register";

const answers = (answer: () => unknown) => ({
  "GET /api/v1/fiscal-cz/sales": () => ({ items: [], nextCursor: null }),
  "GET /api/v1/fiscal-cz/taxpayers": () => ({ items: [taxpayerRow], nextCursor: null }),
  "POST /api/v1/fiscal-cz/sales": answer,
});

async function fill(dialog: HTMLElement): Promise<void> {
  fireEvent.change(await within(dialog).findByLabelText(/Taxpayer/), { target: { value: taxpayerId } });
  fireEvent.change(within(dialog).getByLabelText(/Registration unit/), { target: { value: "11" } });
  fireEvent.change(within(dialog).getByLabelText(/Point of sale/), { target: { value: "POS1" } });
  fireEvent.change(within(dialog).getByLabelText(/Receipt number/), { target: { value: "2027/1" } });
  fireEvent.change(within(dialog).getByLabelText(/Total/), { target: { value: "121,50" } });
}

describe("registering a sale", () => {
  // A3
  it("sends one Idempotency-Key for the intention, the six values, and a wait, however often the button is pressed", async () => {
    tag("requirement", "A3");
    const { client, calls } = fakeClient(
      answers(() => ({ id: "s1", state: "acknowledged", pok: "POK-1", late: false, playground: false })),
    );
    render(
      <Wrapper client={client} permissions={[register]}>
        <SalesPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Register a sale" }));
    const dialog = await screen.findByRole("dialog");
    await fill(dialog);
    const submit = within(dialog).getByRole("button", { name: "Register" });
    fireEvent.click(submit);
    fireEvent.click(submit);
    expect(await within(dialog).findByText(/Acknowledged\. POK:/)).toBeTruthy();
    const posts = calls.filter((call) => call.method === "POST");
    expect(posts).toHaveLength(1);
    const options = posts[0]?.options as {
      query: unknown;
      headers: Record<string, string>;
      body: Record<string, unknown>;
    };
    expect(options.query).toEqual({ wait: 10 });
    expect(options.headers["Idempotency-Key"]).toMatch(/^[0-9a-f-]{36}$/);
    expect(options.body).toMatchObject({
      taxpayerId,
      idJednotky: 11,
      idPokl: "POS1",
      poradCis: "2027/1",
      celkTrzba: 121.5,
    });
    expect(typeof options.body.datTrzby).toBe("string");
  });

  // A3
  it("keeps the same key when a failed registration is repeated", async () => {
    tag("requirement", "A3");
    let attempt = 0;
    const { client, calls } = fakeClient(
      answers(() => {
        attempt += 1;
        if (attempt === 1) {
          throw new Error("network");
        }
        return { id: "s1", state: "pending", pok: null, late: false, playground: false };
      }),
    );
    render(
      <Wrapper client={client} permissions={[register]}>
        <SalesPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Register a sale" }));
    const dialog = await screen.findByRole("dialog");
    await fill(dialog);
    fireEvent.click(within(dialog).getByRole("button", { name: "Register" }));
    await waitFor(() => {
      expect(calls.filter((call) => call.method === "POST")).toHaveLength(1);
    });
    await waitFor(() => {
      expect(within(dialog).getByRole<HTMLButtonElement>("button", { name: "Register" }).disabled).toBe(
        false,
      );
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Register" }));
    expect(await within(dialog).findByText(/Accepted and being sent/)).toBeTruthy();
    const keys = calls
      .filter((call) => call.method === "POST")
      .map((call) => (call.options as { headers: Record<string, string> }).headers["Idempotency-Key"]);
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
  });

  // T9
  it("never shows a code for a sale the playground acknowledged", async () => {
    tag("requirement", "T9");
    const { client } = fakeClient(
      answers(() => ({
        id: "s1",
        state: "acknowledged",
        pok: "PLAYGROUND-POK-MARKER",
        late: false,
        playground: true,
      })),
    );
    render(
      <Wrapper client={client} permissions={[register]}>
        <SalesPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Register a sale" }));
    const dialog = await screen.findByRole("dialog");
    await fill(dialog);
    fireEvent.click(within(dialog).getByRole("button", { name: "Register" }));
    expect(await within(dialog).findByText(/not a registration and has no valid POK/)).toBeTruthy();
    expect(document.documentElement.outerHTML).not.toContain("PLAYGROUND-POK-MARKER");
  });

  // A3
  it("is offered only to who may register", async () => {
    tag("requirement", "A3");
    const { client } = fakeClient(answers(() => ({})));
    render(
      <Wrapper client={client} permissions={["FiscalCz.Sales.Read"]}>
        <SalesPage />
      </Wrapper>,
    );
    await screen.findByRole("heading", { name: "Registered sales" });
    expect(screen.queryByRole("button", { name: "Register a sale" })).toBeNull();
  });
});
