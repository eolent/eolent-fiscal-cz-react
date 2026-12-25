import { useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { usePermission } from "@eolent/core/react";
import {
  ProblemAlert,
  RecordLink,
  RecordSection,
  useCreateRequest,
  useGridQuery,
  useSelectedRecord,
  useT,
} from "@eolent/shell";
import { useList, useResource } from "@eolent/shell/data";
import type { FieldSpec } from "@eolent/shell/forms";
import {
  Button,
  Code,
  DataGrid,
  EmptyState,
  LoadMore,
  Page,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Toolbar,
} from "@eolent/ui";
import type { DataGridLabels, GridColumn } from "@eolent/ui";
import type { FiscalCzFilterableProperties, FiscalCzSortableProperties } from "./api.ts";
import { useClient } from "./client.tsx";
import { RegisterSaleDialog } from "./register.tsx";
import { Marks, StateBadge, saleStates, stateTone, useCrowns, useDateTime } from "./display.tsx";
import type { SaleAttemptResponse, SaleDetailResponse, SaleResponse } from "./types.ts";

type SalesPath = "/api/v1/fiscal-cz/sales";
const sortable: readonly FiscalCzSortableProperties[SalesPath][] = [];
const filterable: readonly FiscalCzFilterableProperties[SalesPath][] = ["taxpayerId", "state", "createdAt"];

function useLabels(): DataGridLabels {
  const t = useT();
  return useMemo(
    () => ({
      filterBy: (header: string) => t("fiscal-cz.grid.filterBy", { header }),
      from: (header: string) => t("fiscal-cz.grid.from", { header }),
      to: (header: string) => t("fiscal-cz.grid.to", { header }),
      any: t("fiscal-cz.grid.any"),
      columns: t("fiscal-cz.grid.columns"),
      loading: t("shell.loading"),
    }),
    [t],
  );
}

/**
 * The POK of a sale as text, or nothing. A sale the playground acknowledged has a POK ending in `-ff` and is not a registration: its code is never shown as one (PRD T9), so a playground sale shows no POK at all and
 * carries the _Playground_ mark instead.
 */
export function pokOf(sale: Pick<SaleResponse, "pok" | "playground">): string | undefined {
  return sale.playground || sale.pok === null || sale.pok === "" ? undefined : sale.pok;
}

/** The taxpayers as filter options, read only for a caller who may (the taxpayers need `FiscalCz.Settings.Manage`); without it the list has no filter on the taxpayer. */
export function useTaxpayerOptions():
  readonly { readonly value: string; readonly label: string }[] | undefined {
  const client = useClient();
  const allowed = usePermission("FiscalCz.Settings.Manage");
  const { result } = useResource(
    async (signal) =>
      allowed
        ? await client.get("/api/v1/fiscal-cz/taxpayers", { query: { limit: 100 }, signal })
        : undefined,
    [client, allowed],
  );
  return useMemo(
    () =>
      result.state === "done" && result.value !== undefined
        ? result.value.items.map((taxpayer) => ({ value: taxpayer.id, label: taxpayer.eicPopl }))
        : undefined,
    [result],
  );
}

/**
 * The registered sales of the tenant (PRD A1), newest first, with filters on the taxpayer, the state and the date in the address; the open sale (`/fiscal-cz/sales/<id>`) is shown under the list with its attempts and,
 * for a rejected sale, _Resend_ (A2). A sale the playground acknowledged shows no POK (T9).
 */
export function SalesPage(): ReactNode {
  const t = useT();
  const client = useClient();
  const dateTime = useDateTime();
  const crowns = useCrowns();
  const [selected, setSelected] = useSelectedRecord("/fiscal-cz/sales");
  const taxpayers = useTaxpayerOptions();
  const mayRegister = usePermission("FiscalCz.Sales.Register");
  const [registering, setRegistering] = useState(false);
  // "+ Create" in the shell reaches this page with `?new=1`, which opens the form.
  useCreateRequest(() => {
    setRegistering(mayRegister);
  });
  const grid = useGridQuery<FiscalCzSortableProperties[SalesPath], FiscalCzFilterableProperties[SalesPath]>({
    sortable,
    filterable,
  });
  const list = useList(
    (cursor, signal) =>
      client.get("/api/v1/fiscal-cz/sales", {
        query: { limit: 25, ...(cursor === undefined ? {} : { cursor }) },
        filter: grid.apiFilter,
        signal,
      }),
    [client, grid.key],
  );
  // The columns are built once per language, so they call the latest function through a ref.
  const open = useRef(setSelected);
  open.current = setSelected;
  const columns = useMemo<readonly GridColumn<SaleResponse>[]>(
    () => [
      {
        id: "poradCis",
        header: t("fiscal-cz.field.poradCis"),
        hideable: false,
        cell: (sale) => (
          <RecordLink
            base="/fiscal-cz/sales"
            id={sale.id}
            variant="ghost"
            size="sm"
            onSelect={() => {
              open.current(sale.id);
            }}
          >
            {sale.poradCis ?? t("fiscal-cz.noNumber")}
          </RecordLink>
        ),
      },
      {
        id: "taxpayerId",
        header: t("fiscal-cz.field.taxpayer"),
        ...(taxpayers === undefined ? {} : { filter: { kind: "select" as const, options: taxpayers } }),
        cell: (sale) => sale.eicPopl ?? "",
      },
      { id: "datTrzby", header: t("fiscal-cz.field.datTrzby"), cell: (sale) => dateTime(sale.datTrzby) },
      { id: "celkTrzba", header: t("fiscal-cz.field.celkTrzba"), cell: (sale) => crowns(sale.celkTrzba) },
      {
        id: "state",
        header: t("fiscal-cz.field.state"),
        filter: {
          kind: "select",
          options: saleStates.map((value) => ({ value, label: t(`fiscal-cz.state.${value}`) })),
        },
        cell: (sale) => <StateBadge state={sale.state} />,
      },
      {
        id: "marks",
        header: t("fiscal-cz.field.marks"),
        cell: (sale) => <Marks playground={sale.playground} late={sale.late} overdue={sale.overdue} />,
      },
      { id: "pok", header: t("fiscal-cz.field.pok"), cell: (sale) => pokOf(sale) ?? "" },
      {
        id: "createdAt",
        header: t("fiscal-cz.field.createdAt"),
        filter: { kind: "range", type: "datetime" },
        cell: (sale) => dateTime(sale.createdAt),
      },
    ],
    [t, dateTime, crowns, taxpayers],
  );
  const labels = useLabels();
  return (
    <Page
      title={t("fiscal-cz.sales.title")}
      actions={
        mayRegister ? (
          <Button
            onClick={() => {
              setRegistering(true);
            }}
          >
            {t("fiscal-cz.register.open")}
          </Button>
        ) : undefined
      }
      detail={
        selected === undefined ? null : (
          <SaleDetail
            key={selected}
            saleId={selected}
            onChanged={list.reload}
            onClose={() => {
              setSelected(undefined);
            }}
          />
        )
      }
    >
      {registering ? (
        <RegisterSaleDialog
          onClose={() => {
            setRegistering(false);
            list.reload();
          }}
          onOpen={(id) => {
            setRegistering(false);
            list.reload();
            setSelected(id);
          }}
        />
      ) : null}
      {grid.filtered ? (
        <Toolbar>
          <Button variant="ghost" onClick={grid.clear}>
            {t("fiscal-cz.filter.clear")}
          </Button>
        </Toolbar>
      ) : null}
      {list.problem === undefined ? null : <ProblemAlert problem={list.problem} onRetry={list.reload} />}
      <DataGrid
        columns={columns}
        rows={list.items}
        getRowId={(sale) => sale.id}
        labels={labels}
        sort={grid.sort}
        onSortChange={grid.onSortChange}
        filters={grid.filters}
        onFiltersChange={grid.onFiltersChange}
        loading={list.loading}
        empty={
          list.problem === undefined ? (
            <EmptyState>{t(grid.filtered ? "fiscal-cz.empty" : "fiscal-cz.sales.none")}</EmptyState>
          ) : undefined
        }
      />
      <LoadMore
        hasMore={list.hasMore}
        loading={list.loading}
        onMore={list.more}
        label={t("fiscal-cz.more")}
        loadingLabel={t("shell.loading")}
      />
    </Page>
  );
}

/** A sale with the plain properties the fields of its `RecordSection` name. */
type SaleRecord = SaleDetailResponse & {
  readonly mode: string;
  readonly pokText: string;
  readonly warningsText: string;
  readonly notice: string;
};

function SaleDetail(props: {
  readonly saleId: string;
  readonly onChanged: () => void;
  readonly onClose: () => void;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const { saleId } = props;
  // A sale rejected before it had its six values cannot be resent (the backend answers 422): the screen says so instead of offering the button.
  const resendable = (sale: SaleDetailResponse): boolean =>
    sale.state === "rejected" && sale.idJednotky !== null;
  const fields = (sale: SaleRecord): readonly FieldSpec[] => [
    {
      name: "state",
      label: t("fiscal-cz.field.state"),
      display: "badge",
      readOnly: true,
      options: saleStates.map((value) => ({ value, label: t(`fiscal-cz.state.${value}`) })),
      tones: Object.fromEntries(saleStates.map((value) => [value, stateTone(value)])),
    },
    {
      name: "mode",
      label: t("fiscal-cz.field.environment"),
      display: "badge",
      readOnly: true,
      options: [
        { value: "production", label: t("fiscal-cz.environment.production") },
        { value: "playground", label: t("fiscal-cz.environment.playground") },
      ],
      tones: { production: "outline", playground: "secondary" },
    },
    { name: "id", label: t("fiscal-cz.field.id"), display: "code", readOnly: true },
    { name: "eicPopl", label: t("fiscal-cz.field.taxpayer"), readOnly: true },
    { name: "idJednotky", label: t("fiscal-cz.field.idJednotky"), readOnly: true },
    { name: "idPokl", label: t("fiscal-cz.field.idPokl"), readOnly: true },
    { name: "poradCis", label: t("fiscal-cz.field.poradCis"), readOnly: true },
    { name: "datTrzby", label: t("fiscal-cz.field.datTrzby"), display: "datetime", readOnly: true },
    {
      name: "celkTrzba",
      label: t("fiscal-cz.field.celkTrzba"),
      display: "money",
      currency: "CZK",
      readOnly: true,
    },
    ...(sale.pokText === ""
      ? []
      : [{ name: "pokText", label: t("fiscal-cz.field.pok"), display: "code", readOnly: true } as const]),
    ...(sale.warningsText === ""
      ? []
      : [{ name: "warningsText", label: t("fiscal-cz.field.warnings"), readOnly: true } as const]),
    ...(sale.lastErrorCode === null
      ? []
      : [
          { name: "lastErrorCode", label: t("fiscal-cz.field.errorCode"), readOnly: true } as const,
          {
            name: "lastErrorText",
            label: t("fiscal-cz.field.errorText"),
            readOnly: true,
            wide: true,
          } as const,
        ]),
    ...(sale.notice === ""
      ? []
      : [{ name: "notice", label: t("fiscal-cz.field.notice"), readOnly: true, wide: true } as const]),
    { name: "attempts", label: t("fiscal-cz.field.attempts"), readOnly: true },
    { name: "createdAt", label: t("fiscal-cz.field.createdAt"), display: "datetime", readOnly: true },
  ];
  return (
    <RecordSection<SaleRecord>
      load={async (signal) => {
        const sale = await client.get("/api/v1/fiscal-cz/sales/{saleId}", { path: { saleId }, signal });
        const lacksValues = sale.state === "rejected" && sale.idJednotky === null;
        return {
          ...sale,
          mode: sale.playground ? "playground" : "production",
          pokText: pokOf(sale) ?? "",
          warningsText: sale.warnings.join(", "),
          notice: sale.playground
            ? t("fiscal-cz.notice.playground")
            : lacksValues
              ? t("fiscal-cz.notice.cannotResend")
              : "",
        };
      }}
      title={(sale) => sale.poradCis ?? t("fiscal-cz.noNumber")}
      fields={fields}
      stateField="state"
      moving={(sale) => sale.state === "pending" || sale.state === "sending" || sale.state === "retryWait"}
      actions={[
        {
          id: "resend",
          label: t("fiscal-cz.action.resend"),
          permission: "FiscalCz.Sales.Resend",
          shown: resendable,
          run: () => client.post("/api/v1/fiscal-cz/sales/{saleId}/resend", { path: { saleId } }),
          success: t("fiscal-cz.action.resend.done"),
        },
      ]}
      related={[
        {
          id: "attempts",
          title: t("fiscal-cz.attempts.title"),
          permission: "FiscalCz.Sales.Read",
          render: (sale) => <Attempts attempts={sale.attemptList} />,
        },
      ]}
      onChanged={props.onChanged}
      onClose={props.onClose}
    />
  );
}

/** The attempts of a sale in the order they were made (PRD O4): the number, the message uuid, whether it was the first, the time and what the authority answered. */
function Attempts(props: { readonly attempts: readonly SaleAttemptResponse[] }): ReactNode {
  const t = useT();
  const dateTime = useDateTime();
  if (props.attempts.length === 0) {
    return <EmptyState>{t("fiscal-cz.attempts.none")}</EmptyState>;
  }
  return (
    <Stack>
      <Table aria-label={t("fiscal-cz.attempts.title")}>
        <TableHeader>
          <TableRow>
            <TableHead>{t("fiscal-cz.attempt.number")}</TableHead>
            <TableHead>{t("fiscal-cz.attempt.startedAt")}</TableHead>
            <TableHead>{t("fiscal-cz.attempt.uuid")}</TableHead>
            <TableHead>{t("fiscal-cz.attempt.first")}</TableHead>
            <TableHead>{t("fiscal-cz.attempt.outcome")}</TableHead>
            <TableHead>{t("fiscal-cz.attempt.errorCode")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {props.attempts.map((attempt) => (
            <TableRow key={attempt.number}>
              <TableCell>{attempt.number}</TableCell>
              <TableCell>{dateTime(attempt.startedAt)}</TableCell>
              <TableCell>
                <Code size="sm">{attempt.uuidZpravy}</Code>
              </TableCell>
              <TableCell>{t(attempt.prvniZaslani ? "fiscal-cz.yes" : "fiscal-cz.no")}</TableCell>
              <TableCell>{attempt.outcome ?? ""}</TableCell>
              <TableCell>{attempt.errorCode ?? ""}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Stack>
  );
}
