# Method

## Reading a transaction with `@stellar/stellar-sdk` 17

Checked against the installed 17.5.0 type definitions and pinned by `test/sdk-probe.test.ts`.
Version 17 uses `.type` strings and plain properties, not `.switch()` and getter methods.

| Step | Call |
|---|---|
| Parse the envelope | `TransactionBuilder.fromXdr(record.envelope_xdr, passphrase)` |
| Unwrap a fee bump | `parsed instanceof FeeBumpTransaction`, then `parsed.innerTransaction`; `parsed.feeSource` |
| Pick the operation | `tx.operations[0]`, require `op.type === "invokeHostFunction"` |
| Require a contract call | `op.func.type === "hostFunctionTypeInvokeContract"` |
| Contract, name, arguments | `op.func.invokeContract.contractAddress`, `.functionName.toString()`, `.args` |
| Contract address text | `Address.fromScAddress(contractAddress).toString()` |
| Payer and payee | `Address.fromScVal(args[0])`, `Address.fromScVal(args[1])`, both of type `scvAddress` |
| Amount | `scValToNative(args[2])`, type `scvI128`, gives a `bigint` of stroops |

`Address` handles G (account), C (contract), M (muxed account) and W (muxed contract) addresses.

## Why Horizon and not Stellar RPC

The tracker needs history. Stellar RPC keeps about 7 days for most methods and SDF runs no public
mainnet RPC server. SDF's public Horizon keeps about 1 year of mainnet history and returns up to 200
transactions per request. RPC event queries could later cover the most recent days.

SDF's documentation says its hosted Horizon is nearing end of life in favour of RPC
([compare data products](https://developers.stellar.org/docs/data/index#compare-data-products),
read 14 Dec 2026). The Horizon address can be changed with `HORIZON_PUBNET_URL` and
`HORIZON_TESTNET_URL`.

## How a transaction is judged

`src/decode/decodeTransaction.ts` takes one Horizon record and returns a payment, a failed
settlement, or "other" with a reason.

1. Horizon's fee account or source account must be in the facilitator registry, and the envelope
   itself must name the same accounts.
2. The envelope must hold exactly one contract call named `transfer` with two addresses and a
   positive `i128` amount.
3. The token is called USDC only when the contract is Circle's USDC contract for that network.
   Other tokens are kept as `UNKNOWN`, with no decimals claimed.
4. The payer must not be a facilitator account, or the account that sends or pays for the
   transaction: in x402 the payer only signs an authorisation. This drops a facilitator moving its
   own funds.
5. Muxed addresses (M and W) are kept as shown, and grouped under the G or C address behind them.
   Only the payee may be muxed.

Rail402's `upto` settlements have a different shape and are counted as other activity for now.

An account that sends a transfer of this shape through a listed facilitator account is counted even
if it did not use x402; the ledger does not say which.

## Saved mainnet page

The newest 200 transactions of the Built on Stellar account, from 10 Dec 2026 21:26 UTC to
14 Dec 2026 10:30 UTC, decode as:

| Result | Count |
|---|---|
| Payments (all USDC) | 197 |
| of which payer and payee are the same account | 177 |
| Other (no facilitator account involved) | 3 |

The 197 payments total 0.1831732 USDC. These are other people's payments, observed on the ledger.

## Totals

- **Raw** counts every USDC payment. **Organic** is raw minus self-payments, where the payer and the
  payee are the same account or contract. Organic does not mean proven to be a real sale: two
  accounts owned by one person still count.
- Transfers of other tokens are listed in `payments.json` but left out of every payment count and
  total; `summary.json` reports how many as `unknownTokenPayments`. `failed` counts failed
  settlements of any token, because a failed one moved nothing.
- **Top payer share** is the fraction of payments made by the busiest payer.
- `byDay` leaves out days with no payments, and `byFacilitator` lists only facilitators with at
  least one payment or failure.
- Days are UTC. Amounts are integer stroops (1 USDC = 10,000,000).
