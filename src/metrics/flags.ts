import type { Payment } from "../decode/decodeTransaction.js";

export type FlaggedPayment = Payment & { flags: { selfPayment: boolean } };

/** A self-payment is an account or contract paying itself, whatever muxed form it used. */
export const withFlags = (payment: Payment): FlaggedPayment => ({
  ...payment,
  flags: { selfPayment: payment.payerBase === payment.payToBase },
});
