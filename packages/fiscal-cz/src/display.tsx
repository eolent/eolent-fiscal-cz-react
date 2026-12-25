import { useMemo } from "react";
import type { ReactNode } from "react";
import { useCulture, useT } from "@eolent/shell";
import { Badge } from "@eolent/ui";

/** The states of a sale, in the order of its life (PRD section 5). */
export const saleStates = ["pending", "sending", "retryWait", "acknowledged", "rejected"] as const;

/** A date with the time of day, as the reader's culture writes it; empty for a missing value. */
export function useDateTime(): (value: string | null | undefined) => string {
  const culture = useCulture();
  return useMemo(
    () => (value) =>
      value === null || value === undefined || value === ""
        ? ""
        : new Intl.DateTimeFormat(culture, { dateStyle: "medium", timeStyle: "short" }).format(
            new Date(value),
          ),
    [culture],
  );
}

/** An amount in Czech crowns as the reader's culture writes it; empty for a missing value. */
export function useCrowns(): (value: number | null | undefined) => string {
  const culture = useCulture();
  return useMemo(
    () => (value) =>
      value === null || value === undefined
        ? ""
        : new Intl.NumberFormat(culture, { style: "currency", currency: "CZK" }).format(value),
    [culture],
  );
}

/** The variant of the badge of a state. */
export function stateTone(state: string): "success" | "destructive" | "secondary" | "outline" {
  return state === "acknowledged"
    ? "success"
    : state === "rejected"
      ? "destructive"
      : state === "retryWait"
        ? "secondary"
        : "outline";
}

/** A badge for the state of a sale. */
export function StateBadge(props: { readonly state: string }): ReactNode {
  const t = useT();
  const known = (saleStates as readonly string[]).includes(props.state);
  return (
    <Badge variant={stateTone(props.state)}>
      {known ? t(`fiscal-cz.state.${props.state}`) : props.state}
    </Badge>
  );
}

/**
 * The marks of a sale: _Playground_ for one the test system acknowledged (PRD T9: it is never shown as a valid code), _Late_ for one acknowledged more than 48 hours after its time and _Overdue_ for one that
 * is not acknowledged yet and has waited for the first alert (T10).
 */
export function Marks(props: {
  readonly playground: boolean;
  readonly late: boolean;
  readonly overdue: boolean;
}): ReactNode {
  const t = useT();
  return (
    <>
      {props.playground ? <Badge variant="secondary">{t("fiscal-cz.mark.playground")}</Badge> : null}
      {props.late ? <Badge variant="destructive">{t("fiscal-cz.mark.late")}</Badge> : null}
      {props.overdue ? <Badge variant="destructive">{t("fiscal-cz.mark.overdue")}</Badge> : null}
    </>
  );
}
