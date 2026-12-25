import type { operations } from "./generated/schema.ts";

type Sales = operations["fiscalCzSalesList"]["responses"]["200"]["content"]["application/json"];
type Taxpayers = operations["fiscalCzTaxpayersList"]["responses"]["200"]["content"]["application/json"];

/** A sale as the API shows it (`GET /api/v1/fiscal-cz/sales`). */
export type SaleResponse = NonNullable<Sales["items"]>[number];

/** A taxpayer as the API shows it (`GET /api/v1/fiscal-cz/taxpayers`); the certificate itself is never in it. */
export type TaxpayerResponse = NonNullable<Taxpayers["items"]>[number];

type SaleDetail = operations["fiscalCzSalesGet"]["responses"]["200"]["content"]["application/json"];

/** A sale with its attempts (`GET /api/v1/fiscal-cz/sales/{saleId}`). */
export type SaleDetailResponse = SaleDetail;

/** One attempt of a sale: its own number and message uuid, and what the authority answered. */
export type SaleAttemptResponse = NonNullable<SaleDetail["attemptList"]>[number];
