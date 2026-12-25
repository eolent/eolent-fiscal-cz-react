import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { ProblemAlert, useT } from "@eolent/shell";
import { useChange } from "@eolent/shell/data";
import { Fields, FormActions, useValidation } from "@eolent/shell/forms";
import type { FieldSpec, Values } from "@eolent/shell/forms";
import { Alert, AlertDescription, Badge, Button, Code, Dialog, Stack, Text } from "@eolent/ui";
import { useClient } from "./client.tsx";
import type { RegisteredSaleResponse } from "./types.ts";
import { pokOf, useTaxpayerOptions } from "./sales.tsx";

/** The longest the registration may hold its answer for the acknowledgement (seconds): the backend's limit (PRD A3). */
const waitSeconds = 10;

/** The moment now as the value of a `datetime-local` input, in the reader's time zone, to the minute. */
function nowForInput(): string {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

/**
 * What a registration answered, in words: a production acknowledgement shows its POK; a sale the playground acknowledged says so and shows no code (PRD T9); anything else is accepted and being sent, with its state
 * (the answer is held for at most a few seconds, so it is often not acknowledged yet).
 */
function Result(props: { readonly result: RegisteredSaleResponse; readonly onOpen: () => void }): ReactNode {
  const t = useT();
  const { result } = props;
  const pok = pokOf(result);
  return (
    <Stack>
      {result.playground ? (
        <Alert variant="default">
          <AlertDescription>{t("fiscal-cz.register.result.playground")}</AlertDescription>
        </Alert>
      ) : pok !== undefined ? (
        <Alert variant="default">
          <AlertDescription>
            {t("fiscal-cz.register.result.acknowledged")} <Code>{pok}</Code>
          </AlertDescription>
        </Alert>
      ) : (
        <Alert variant="default">
          <AlertDescription>
            {t(
              result.state === "rejected"
                ? "fiscal-cz.register.result.rejected"
                : "fiscal-cz.register.result.accepted",
            )}
          </AlertDescription>
        </Alert>
      )}
      {result.late ? <Badge variant="destructive">{t("fiscal-cz.mark.late")}</Badge> : null}
      <Text size="sm" tone="muted">
        {t("fiscal-cz.register.result.help")}
      </Text>
      <Button onClick={props.onOpen}>{t("fiscal-cz.register.result.open")}</Button>
    </Stack>
  );
}

/**
 * The direct registration of a sale for a cash register that does not use Payments (PRD A3): the taxpayer, the unit, the point of sale, the number, the time and the amount. One `Idempotency-Key` is made for the
 * intention and kept for every retry of it (`useChange`), so pressing the button again or retrying after a failure never registers the sale twice; it is renewed only after a success. The call asks the backend to
 * hold its answer for a few seconds, so the acknowledgement is often in the answer.
 */
export function RegisterSaleDialog(props: {
  readonly onClose: () => void;
  readonly onOpen: (id: string) => void;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const change = useChange();
  const taxpayers = useTaxpayerOptions();
  const [result, setResult] = useState<RegisteredSaleResponse | undefined>(undefined);
  const specs = useMemo<readonly FieldSpec[]>(
    () => [
      taxpayers === undefined
        ? { name: "taxpayerId", label: t("fiscal-cz.field.taxpayerId"), required: true, format: "guid" }
        : {
            name: "taxpayerId",
            label: t("fiscal-cz.field.taxpayer"),
            type: "select",
            required: true,
            options: taxpayers,
          },
      { name: "idJednotky", label: t("fiscal-cz.field.idJednotky"), type: "integer", required: true },
      { name: "idPokl", label: t("fiscal-cz.field.idPokl"), required: true, maxLength: 20 },
      { name: "poradCis", label: t("fiscal-cz.field.poradCis"), required: true, maxLength: 25 },
      { name: "datTrzby", label: t("fiscal-cz.field.datTrzby"), type: "datetime", required: true },
      { name: "celkTrzba", label: t("fiscal-cz.field.celkTrzba"), type: "decimal", required: true },
    ],
    [t, taxpayers],
  );
  const [values, setValues] = useState<Values>(() => ({
    taxpayerId: "",
    idJednotky: "",
    idPokl: "",
    poradCis: "",
    datTrzby: nowForInput(),
    celkTrzba: "",
  }));
  const validation = useValidation(specs);
  return (
    <Dialog open onClose={props.onClose} title={t("fiscal-cz.register.title")} dismissible={!change.pending}>
      {result === undefined ? (
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (!validation.check(values)) {
              return;
            }
            void change
              .run(
                (key) =>
                  client.post("/api/v1/fiscal-cz/sales", {
                    query: { wait: waitSeconds },
                    headers: { "Idempotency-Key": key },
                    body: {
                      taxpayerId: values.taxpayerId?.trim() ?? null,
                      idJednotky: Number(values.idJednotky),
                      idPokl: values.idPokl?.trim() ?? null,
                      poradCis: values.poradCis?.trim() ?? null,
                      datTrzby: new Date(values.datTrzby ?? "").toISOString(),
                      celkTrzba: Number((values.celkTrzba ?? "").replace(",", ".")),
                    },
                  }),
                { create: true, success: null },
              )
              .then((answer) => {
                if (answer !== undefined) {
                  setResult(answer);
                }
              });
          }}
        >
          <Stack>
            <Text size="base" tone="muted">
              {t("fiscal-cz.register.help")}
            </Text>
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
                {t("fiscal-cz.register.submit")}
              </Button>
            </FormActions>
          </Stack>
        </form>
      ) : (
        <Result
          result={result}
          onOpen={() => {
            props.onOpen(result.id);
          }}
        />
      )}
    </Dialog>
  );
}
