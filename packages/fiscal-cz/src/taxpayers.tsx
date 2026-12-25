import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { ProblemAlert, RecordLink, RecordSection, useSelectedRecord, useT } from "@eolent/shell";
import { useChange, useList } from "@eolent/shell/data";
import { Fields, FormActions, useValidation } from "@eolent/shell/forms";
import type { FieldSpec, Values } from "@eolent/shell/forms";
import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  ConfirmDialog,
  Dialog,
  EmptyState,
  FormField,
  Input,
  LoadMore,
  Page,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Text,
  Toolbar,
} from "@eolent/ui";
import type { FiscalCzClient } from "./api.ts";
import { useClient } from "./client.tsx";
import { useDateTime } from "./display.tsx";
import type { ConnectionTestResponse, PointOfSaleResponse, TaxpayerResponse, UnitResponse } from "./types.ts";

const manage = "FiscalCz.Settings.Manage";

/** The certificate of a taxpayer as a sentence: whether one is installed and until when. It never says anything else (PRD C3). */
function useCertificateText(): (
  taxpayer: Pick<TaxpayerResponse, "certificateIsSet" | "certificateNotAfter">,
) => string {
  const t = useT();
  const dateTime = useDateTime();
  return (taxpayer) =>
    taxpayer.certificateIsSet
      ? t("fiscal-cz.certificate.installed", { until: dateTime(taxpayer.certificateNotAfter) })
      : t("fiscal-cz.certificate.none");
}

function EnabledBadge(props: { readonly enabled: boolean }): ReactNode {
  const t = useT();
  return (
    <Badge variant={props.enabled ? "success" : "secondary"}>
      {t(props.enabled ? "fiscal-cz.taxpayer.enabled" : "fiscal-cz.taxpayer.disabled")}
    </Badge>
  );
}

/**
 * The taxpayers (PRD A4, C1 to C3): the list, a form to add one, and the open taxpayer (`/fiscal-cz/taxpayers/<id>`) with its fields, _Enable_ and _Disable_, its certificate (write-only), the connection test, and its
 * registration units and points of sale.
 */
export function TaxpayersPage(): ReactNode {
  const t = useT();
  const client = useClient();
  const certificateText = useCertificateText();
  const [selected, setSelected] = useSelectedRecord("/fiscal-cz/taxpayers");
  const [adding, setAdding] = useState(false);
  const list = useList(
    (cursor, signal) =>
      client.get("/api/v1/fiscal-cz/taxpayers", {
        query: { limit: 25, ...(cursor === undefined ? {} : { cursor }) },
        signal,
      }),
    [client],
  );
  return (
    <Page
      title={t("fiscal-cz.taxpayers.title")}
      actions={
        <Button
          onClick={() => {
            setAdding(true);
          }}
        >
          {t("fiscal-cz.taxpayer.add")}
        </Button>
      }
      detail={
        selected === undefined ? null : (
          <TaxpayerDetail
            key={selected}
            taxpayerId={selected}
            onChanged={list.reload}
            onClose={() => {
              setSelected(undefined);
            }}
          />
        )
      }
    >
      {adding ? (
        <CreateTaxpayer
          onClose={() => {
            setAdding(false);
          }}
          onCreated={(id) => {
            setAdding(false);
            list.reload();
            setSelected(id);
          }}
        />
      ) : null}
      {list.problem === undefined ? null : <ProblemAlert problem={list.problem} onRetry={list.reload} />}
      {!list.loading && list.problem === undefined && list.items.length === 0 ? (
        <EmptyState>{t("fiscal-cz.taxpayers.none")}</EmptyState>
      ) : null}
      {list.items.length === 0 ? null : (
        <Table aria-label={t("fiscal-cz.taxpayers.title")}>
          <TableHeader>
            <TableRow>
              <TableHead>{t("fiscal-cz.field.eicPopl")}</TableHead>
              <TableHead>{t("fiscal-cz.field.environment")}</TableHead>
              <TableHead>{t("fiscal-cz.field.enabled")}</TableHead>
              <TableHead>{t("fiscal-cz.field.certificate")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.items.map((taxpayer) => (
              <TableRow key={taxpayer.id} aria-selected={taxpayer.id === selected}>
                <TableCell>
                  <RecordLink
                    base="/fiscal-cz/taxpayers"
                    id={taxpayer.id}
                    variant="ghost"
                    size="sm"
                    onSelect={() => {
                      setSelected(taxpayer.id);
                    }}
                  >
                    {taxpayer.eicPopl}
                  </RecordLink>
                </TableCell>
                <TableCell>{t(`fiscal-cz.environment.${taxpayer.environment}`)}</TableCell>
                <TableCell>
                  <EnabledBadge enabled={taxpayer.enabled} />
                </TableCell>
                <TableCell>{certificateText(taxpayer)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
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

const environments = ["production", "playground"] as const;

function CreateTaxpayer(props: {
  readonly onClose: () => void;
  readonly onCreated: (id: string) => void;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const change = useChange();
  const specs = useMemo<readonly FieldSpec[]>(
    () => [
      { name: "sellerId", label: t("fiscal-cz.field.sellerId"), required: true, format: "guid" },
      { name: "eicPopl", label: t("fiscal-cz.field.eicPopl"), required: true, maxLength: 12 },
      {
        name: "environment",
        label: t("fiscal-cz.field.environment"),
        type: "select",
        required: true,
        options: environments.map((value) => ({ value, label: t(`fiscal-cz.environment.${value}`) })),
      },
      {
        name: "responseTimeLimitSeconds",
        label: t("fiscal-cz.field.responseTimeLimitSeconds"),
        type: "integer",
      },
    ],
    [t],
  );
  const [values, setValues] = useState<Values>({
    sellerId: "",
    eicPopl: "",
    environment: "playground",
    responseTimeLimitSeconds: "",
  });
  const validation = useValidation(specs);
  return (
    <Dialog open onClose={props.onClose} title={t("fiscal-cz.taxpayer.add")} dismissible={!change.pending}>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (!validation.check(values)) {
            return;
          }
          const limit = values.responseTimeLimitSeconds?.trim() ?? "";
          void change
            .run(
              () =>
                client.post("/api/v1/fiscal-cz/taxpayers", {
                  body: {
                    sellerId: values.sellerId?.trim() ?? null,
                    eicPopl: values.eicPopl?.trim() ?? null,
                    environment: values.environment ?? null,
                    authorisingEic: null,
                    multiTaxpayer: null,
                    responseTimeLimitSeconds: limit === "" ? null : Number(limit),
                    defaultUnit: null,
                    defaultPointOfSale: null,
                  },
                }),
              { create: true, success: t("fiscal-cz.taxpayer.added") },
            )
            .then((created) => {
              if (created !== undefined) {
                props.onCreated(created.id);
              }
            });
        }}
      >
        <Stack>
          <Fields
            prefix="fiscal-cz"
            specs={specs}
            values={values}
            errors={{ ...validation.errors, ...change.fields }}
            disabled={change.pending}
            onChange={(name, value) => {
              const next = { ...values, [name]: value };
              setValues(next);
              validation.edit(name, next);
            }}
          />
          {change.problem === undefined || Object.keys(change.fields).length > 0 ? null : (
            <ProblemAlert problem={change.problem} />
          )}
          <FormActions>
            <Button variant="outline" disabled={change.pending} onClick={props.onClose}>
              {t("fiscal-cz.cancel")}
            </Button>
            <Button type="submit" disabled={change.pending}>
              {t("fiscal-cz.taxpayer.create")}
            </Button>
          </FormActions>
        </Stack>
      </form>
    </Dialog>
  );
}

/** A taxpayer with the plain properties the fields of its `RecordSection` name. */
type TaxpayerRecord = TaxpayerResponse & {
  readonly state: string;
  readonly certificateText: string;
};

function numberOrNull(value: string | null): number | null {
  return value === null || value.trim() === "" ? null : Number(value);
}

function TaxpayerDetail(props: {
  readonly taxpayerId: string;
  readonly onChanged: () => void;
  readonly onClose: () => void;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const certificateText = useCertificateText();
  const { taxpayerId } = props;
  const patch = (body: Record<string, unknown>) =>
    client.patch("/api/v1/fiscal-cz/taxpayers/{taxpayerId}", { path: { taxpayerId }, body });
  const fields = (): readonly FieldSpec[] => [
    {
      name: "state",
      label: t("fiscal-cz.field.enabled"),
      display: "badge",
      readOnly: true,
      options: [
        { value: "enabled", label: t("fiscal-cz.taxpayer.enabled") },
        { value: "disabled", label: t("fiscal-cz.taxpayer.disabled") },
      ],
      tones: { enabled: "success", disabled: "secondary" },
    },
    { name: "eicPopl", label: t("fiscal-cz.field.eicPopl"), readOnly: true },
    { name: "environment", label: t("fiscal-cz.field.environment"), readOnly: true },
    { name: "sellerId", label: t("fiscal-cz.field.sellerId"), display: "code", readOnly: true },
    { name: "certificateText", label: t("fiscal-cz.field.certificate"), readOnly: true, wide: true },
    { name: "authorisingEic", label: t("fiscal-cz.field.authorisingEic") },
    {
      name: "multiTaxpayer",
      label: t("fiscal-cz.field.multiTaxpayer"),
      type: "checkbox",
      display: "boolean",
    },
    {
      name: "responseTimeLimitSeconds",
      label: t("fiscal-cz.field.responseTimeLimitSeconds"),
      type: "integer",
    },
    { name: "defaultUnit", label: t("fiscal-cz.field.defaultUnit") },
    { name: "defaultPointOfSale", label: t("fiscal-cz.field.defaultPointOfSale") },
  ];
  return (
    <RecordSection<TaxpayerRecord>
      load={async (signal) => {
        const taxpayer = await client.get("/api/v1/fiscal-cz/taxpayers/{taxpayerId}", {
          path: { taxpayerId },
          signal,
        });
        return {
          ...taxpayer,
          state: taxpayer.enabled ? "enabled" : "disabled",
          certificateText: certificateText(taxpayer),
        };
      }}
      title={(taxpayer) => taxpayer.eicPopl}
      fields={fields()}
      stateField="state"
      update={{
        permission: manage,
        save: (_, changes) =>
          patch({
            ...changes,
            ...("multiTaxpayer" in changes ? { multiTaxpayer: changes.multiTaxpayer === "true" } : {}),
            ...("responseTimeLimitSeconds" in changes
              ? { responseTimeLimitSeconds: numberOrNull(changes.responseTimeLimitSeconds ?? null) }
              : {}),
          }),
      }}
      actions={[
        {
          id: "enable",
          label: t("fiscal-cz.action.enable"),
          permission: manage,
          shown: (taxpayer) => !taxpayer.enabled,
          run: () => patch({ enabled: true }),
          success: t("fiscal-cz.action.enable.done"),
        },
        {
          id: "disable",
          label: t("fiscal-cz.action.disable"),
          permission: manage,
          shown: (taxpayer) => taxpayer.enabled,
          run: () => patch({ enabled: false }),
          success: t("fiscal-cz.action.disable.done"),
        },
      ]}
      related={[
        {
          id: "certificate",
          title: t("fiscal-cz.certificate.title"),
          permission: manage,
          render: (taxpayer, changed) => (
            <CertificatePart taxpayer={taxpayer} client={client} onChanged={changed} />
          ),
        },
        {
          id: "units",
          title: t("fiscal-cz.units.title"),
          permission: manage,
          render: (taxpayer) => <UnitsPart taxpayerId={taxpayer.id} />,
        },
      ]}
      onChanged={props.onChanged}
      onClose={props.onClose}
    />
  );
}

/** The result of a connection test as a sentence. Nothing is registered by a test (PRD A4). */
function TestResult(props: { readonly result: ConnectionTestResponse }): ReactNode {
  const t = useT();
  const { result } = props;
  const text =
    result.result === "works"
      ? t("fiscal-cz.test.works")
      : result.result === "reportsError"
        ? t("fiscal-cz.test.reportsError", { code: result.errorCode ?? 0 })
        : result.result === "noAnswer"
          ? t("fiscal-cz.test.noAnswer")
          : t("fiscal-cz.test.notReady", { problems: result.problems.join(", ") });
  return (
    <Alert variant={result.result === "works" ? "default" : "destructive"}>
      <AlertDescription>
        {text}
        {result.warnings.length === 0
          ? ""
          : ` ${t("fiscal-cz.test.warnings", { codes: result.warnings.join(", ") })}`}
      </AlertDescription>
    </Alert>
  );
}

/**
 * The certificate of a taxpayer, write-only (PRD C3): the screen says whether one is installed and until when, replaces it from a file and a password typed in a dialog that is gone when it closes, removes it after a
 * question, and tests the connection (a send in the authority's verification mode, which registers nothing).
 */
function CertificatePart(props: {
  readonly taxpayer: TaxpayerResponse;
  readonly client: FiscalCzClient;
  readonly onChanged: () => void;
}): ReactNode {
  const t = useT();
  const { taxpayer, client } = props;
  const certificateText = useCertificateText();
  const [uploading, setUploading] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [result, setResult] = useState<ConnectionTestResponse | undefined>(undefined);
  const removal = useChange();
  const probe = useChange();
  const path = { taxpayerId: taxpayer.id };
  return (
    <Stack>
      <Text size="base">{certificateText(taxpayer)}</Text>
      <Text size="base" tone="muted">
        {t("fiscal-cz.certificate.help")}
      </Text>
      <Toolbar>
        <Button
          onClick={() => {
            setUploading(true);
          }}
        >
          {t(taxpayer.certificateIsSet ? "fiscal-cz.certificate.replace" : "fiscal-cz.certificate.upload")}
        </Button>
        {taxpayer.certificateIsSet ? (
          <Button
            variant="outline"
            onClick={() => {
              setRemoving(true);
            }}
          >
            {t("fiscal-cz.certificate.remove")}
          </Button>
        ) : null}
        <Button
          variant="outline"
          disabled={probe.pending}
          onClick={() => {
            void probe
              .run(() => client.post("/api/v1/fiscal-cz/taxpayers/{taxpayerId}/test", { path }), {
                success: null,
                failure: "toast",
              })
              .then(setResult);
          }}
        >
          {t("fiscal-cz.test.run")}
        </Button>
      </Toolbar>
      <Text size="sm" tone="muted">
        {t("fiscal-cz.test.help")}
      </Text>
      {result === undefined ? null : <TestResult result={result} />}
      {uploading ? (
        <UploadCertificate
          client={client}
          taxpayerId={taxpayer.id}
          onClose={() => {
            setUploading(false);
          }}
          onSaved={() => {
            setUploading(false);
            setResult(undefined);
            props.onChanged();
          }}
        />
      ) : null}
      <ConfirmDialog
        open={removing}
        title={t("fiscal-cz.certificate.remove")}
        confirmLabel={t("fiscal-cz.certificate.remove")}
        cancelLabel={t("fiscal-cz.cancel")}
        destructive
        pending={removal.pending}
        onCancel={() => {
          setRemoving(false);
        }}
        onConfirm={() => {
          void removal
            .run(() => client.delete("/api/v1/fiscal-cz/taxpayers/{taxpayerId}/certificate", { path }), {
              success: t("fiscal-cz.certificate.removed"),
              failure: "toast",
            })
            .then((done) => {
              setRemoving(false);
              if (done !== undefined) {
                setResult(undefined);
                props.onChanged();
              }
            });
        }}
      >
        {t("fiscal-cz.certificate.remove.detail")}
      </ConfirmDialog>
    </Stack>
  );
}

/** Reads a file as Base64, without the `data:` prefix. */
function readBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === "string" ? reader.result : "";
      resolve(text.slice(text.indexOf(",") + 1));
    };
    reader.onerror = () => {
      reject(new Error("unreadable"));
    };
    reader.readAsDataURL(file);
  });
}

/**
 * The dialog that sets the certificate. It is mounted only while it is open, so the file and the password it holds are gone when it closes; the password box starts empty every time and is never filled from anything
 * (`autocomplete="new-password"`). Nothing typed here is kept, shown back or put in an address.
 */
function UploadCertificate(props: {
  readonly client: FiscalCzClient;
  readonly taxpayerId: string;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}): ReactNode {
  const t = useT();
  const change = useChange();
  const [file, setFile] = useState<File | undefined>(undefined);
  const [password, setPassword] = useState("");
  const [missing, setMissing] = useState(false);
  return (
    <Dialog
      open
      onClose={props.onClose}
      title={t("fiscal-cz.certificate.upload")}
      dismissible={!change.pending}
    >
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          // An empty password or no file is never sent: the backend refuses them anyway.
          if (file === undefined || password === "") {
            setMissing(true);
            return;
          }
          void change
            .run(
              async () =>
                props.client.put("/api/v1/fiscal-cz/taxpayers/{taxpayerId}/certificate", {
                  path: { taxpayerId: props.taxpayerId },
                  body: { certificate: await readBase64(file), password },
                }),
              { success: t("fiscal-cz.certificate.saved") },
            )
            .then((saved) => {
              if (saved !== undefined) {
                setPassword("");
                setFile(undefined);
                props.onSaved();
              }
            });
        }}
      >
        <Stack>
          <Text size="base" tone="muted">
            {t("fiscal-cz.certificate.upload.help")}
          </Text>
          <FormField
            htmlFor="certificate-file"
            label={t("fiscal-cz.certificate.file")}
            error={missing && file === undefined ? t("fiscal-cz.certificate.missing") : undefined}
          >
            <Input
              id="certificate-file"
              type="file"
              accept=".p12,.pfx"
              disabled={change.pending}
              onChange={(event) => {
                setFile(event.target.files?.[0]);
                setMissing(false);
              }}
            />
          </FormField>
          <FormField
            htmlFor="certificate-password"
            label={t("fiscal-cz.certificate.password")}
            error={missing && password === "" ? t("fiscal-cz.certificate.missing") : undefined}
          >
            <Input
              id="certificate-password"
              type="password"
              autoComplete="new-password"
              spellCheck={false}
              value={password}
              disabled={change.pending}
              onChange={(event) => {
                setPassword(event.target.value);
                setMissing(false);
              }}
            />
          </FormField>
          {change.problem === undefined ? null : <ProblemAlert problem={change.problem} />}
          <FormActions>
            <Button variant="outline" disabled={change.pending} onClick={props.onClose}>
              {t("fiscal-cz.cancel")}
            </Button>
            <Button type="submit" disabled={change.pending}>
              {t("fiscal-cz.certificate.save")}
            </Button>
          </FormActions>
        </Stack>
      </form>
    </Dialog>
  );
}

/** The registration units of a taxpayer (PRD C2), each with its points of sale; a unit number that breaks the authority's soft rule shows its warning and is never refused. */
function UnitsPart(props: { readonly taxpayerId: string }): ReactNode {
  const t = useT();
  const client = useClient();
  const { taxpayerId } = props;
  const [adding, setAdding] = useState(false);
  const units = useList(
    (cursor, signal) =>
      client.get("/api/v1/fiscal-cz/units", {
        query: { limit: 100, ...(cursor === undefined ? {} : { cursor }) },
        filter: { taxpayerId },
        signal,
      }),
    [client, taxpayerId],
  );
  return (
    <Stack>
      <Toolbar>
        <Button
          onClick={() => {
            setAdding(true);
          }}
        >
          {t("fiscal-cz.unit.add")}
        </Button>
      </Toolbar>
      {adding ? (
        <AddUnit
          taxpayerId={taxpayerId}
          onClose={() => {
            setAdding(false);
          }}
          onAdded={() => {
            setAdding(false);
            units.reload();
          }}
        />
      ) : null}
      {units.problem === undefined ? null : <ProblemAlert problem={units.problem} onRetry={units.reload} />}
      {!units.loading && units.problem === undefined && units.items.length === 0 ? (
        <EmptyState>{t("fiscal-cz.units.none")}</EmptyState>
      ) : null}
      {units.items.map((unit) => (
        <UnitRow key={unit.id} unit={unit} />
      ))}
    </Stack>
  );
}

function UnitRow(props: { readonly unit: UnitResponse }): ReactNode {
  const t = useT();
  const client = useClient();
  const { unit } = props;
  const [adding, setAdding] = useState(false);
  const points = useList(
    (cursor, signal) =>
      client.get("/api/v1/fiscal-cz/points-of-sale", {
        query: { limit: 100, ...(cursor === undefined ? {} : { cursor }) },
        filter: { unitId: unit.id },
        signal,
      }),
    [client, unit.id],
  );
  return (
    <Stack gap="xs">
      <Stack direction="horizontal" gap="sm" align="center" wrap>
        <Text as="span" weight="medium">
          {t("fiscal-cz.unit.label", { number: unit.idJednotky, name: unit.name })}
        </Text>
        {unit.warnings.includes("unit.softRule") ? (
          <Badge variant="secondary">{t("fiscal-cz.unit.softRule")}</Badge>
        ) : null}
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            setAdding(true);
          }}
        >
          {t("fiscal-cz.point.add")}
        </Button>
      </Stack>
      {adding ? (
        <AddPoint
          unitId={unit.id}
          onClose={() => {
            setAdding(false);
          }}
          onAdded={() => {
            setAdding(false);
            points.reload();
          }}
        />
      ) : null}
      {points.problem === undefined ? null : (
        <ProblemAlert problem={points.problem} onRetry={points.reload} />
      )}
      {points.items.length === 0 ? (
        <Text size="sm" tone="muted">
          {t("fiscal-cz.points.none")}
        </Text>
      ) : (
        <ul>
          {points.items.map((point: PointOfSaleResponse) => (
            <li key={point.id}>
              {point.name === null || point.name === "" ? point.idPokl : `${point.idPokl}, ${point.name}`}
            </li>
          ))}
        </ul>
      )}
    </Stack>
  );
}

function AddUnit(props: {
  readonly taxpayerId: string;
  readonly onClose: () => void;
  readonly onAdded: () => void;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const change = useChange();
  const specs = useMemo<readonly FieldSpec[]>(
    () => [
      { name: "idJednotky", label: t("fiscal-cz.field.idJednotky"), type: "integer", required: true },
      { name: "name", label: t("fiscal-cz.field.name"), required: true, maxLength: 100 },
    ],
    [t],
  );
  const [values, setValues] = useState<Values>({ idJednotky: "", name: "" });
  const validation = useValidation(specs);
  return (
    <Dialog open onClose={props.onClose} title={t("fiscal-cz.unit.add")} dismissible={!change.pending}>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (!validation.check(values)) {
            return;
          }
          void change
            .run(
              () =>
                client.post("/api/v1/fiscal-cz/units", {
                  body: {
                    taxpayerId: props.taxpayerId,
                    idJednotky: Number(values.idJednotky),
                    name: values.name?.trim() ?? null,
                  },
                }),
              { create: true, success: t("fiscal-cz.unit.added") },
            )
            .then((added) => {
              if (added !== undefined) {
                props.onAdded();
              }
            });
        }}
      >
        <Stack>
          <Fields
            prefix="fiscal-cz"
            specs={specs}
            values={values}
            errors={{ ...validation.errors, ...change.fields }}
            disabled={change.pending}
            onChange={(name, value) => {
              const next = { ...values, [name]: value };
              setValues(next);
              validation.edit(name, next);
            }}
          />
          {change.problem === undefined || Object.keys(change.fields).length > 0 ? null : (
            <ProblemAlert problem={change.problem} />
          )}
          <FormActions>
            <Button variant="outline" disabled={change.pending} onClick={props.onClose}>
              {t("fiscal-cz.cancel")}
            </Button>
            <Button type="submit" disabled={change.pending}>
              {t("fiscal-cz.unit.create")}
            </Button>
          </FormActions>
        </Stack>
      </form>
    </Dialog>
  );
}

function AddPoint(props: {
  readonly unitId: string;
  readonly onClose: () => void;
  readonly onAdded: () => void;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const change = useChange();
  const specs = useMemo<readonly FieldSpec[]>(
    () => [
      { name: "idPokl", label: t("fiscal-cz.field.idPokl"), required: true, maxLength: 20 },
      { name: "name", label: t("fiscal-cz.field.name"), maxLength: 100 },
    ],
    [t],
  );
  const [values, setValues] = useState<Values>({ idPokl: "", name: "" });
  const validation = useValidation(specs);
  return (
    <Dialog open onClose={props.onClose} title={t("fiscal-cz.point.add")} dismissible={!change.pending}>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (!validation.check(values)) {
            return;
          }
          const name = values.name?.trim() ?? "";
          void change
            .run(
              () =>
                client.post("/api/v1/fiscal-cz/points-of-sale", {
                  body: {
                    unitId: props.unitId,
                    idPokl: values.idPokl?.trim() ?? null,
                    name: name === "" ? null : name,
                  },
                }),
              { create: true, success: t("fiscal-cz.point.added") },
            )
            .then((added) => {
              if (added !== undefined) {
                props.onAdded();
              }
            });
        }}
      >
        <Stack>
          <Fields
            prefix="fiscal-cz"
            specs={specs}
            values={values}
            errors={{ ...validation.errors, ...change.fields }}
            disabled={change.pending}
            onChange={(name, value) => {
              const next = { ...values, [name]: value };
              setValues(next);
              validation.edit(name, next);
            }}
          />
          {change.problem === undefined || Object.keys(change.fields).length > 0 ? null : (
            <ProblemAlert problem={change.problem} />
          )}
          <FormActions>
            <Button variant="outline" disabled={change.pending} onClick={props.onClose}>
              {t("fiscal-cz.cancel")}
            </Button>
            <Button type="submit" disabled={change.pending}>
              {t("fiscal-cz.point.create")}
            </Button>
          </FormActions>
        </Stack>
      </form>
    </Dialog>
  );
}
