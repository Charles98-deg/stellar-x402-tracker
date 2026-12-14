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
