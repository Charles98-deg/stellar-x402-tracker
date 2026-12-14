# Fixtures

Real responses from SDF's public Horizon servers, saved byte for byte by
`scripts/fetch-fixtures.ts` (`npm run fixtures`). Last run 2026-12-14T17:49:55.272Z.

The payments in them are other people's, observed on the public ledger.

`testnet-anchor-page.json` was fetched **before the Stellar testnet reset of 16 Dec 2026**. Its
hashes cannot be checked on an explorer after the reset. It is for unit tests only.

| File | Source |
|---|---|
| `pubnet-anchor-page.json` | https://horizon.stellar.org/accounts/GA5SXMFJTUPTZRIEKM6XZLCYOZRMUEE6KGAHL3GXDBG64DYOUIWYIF3M/transactions?order=desc&limit=200&include_failed=true |
| `testnet-anchor-page.json` | https://horizon-testnet.stellar.org/accounts/GC5OLUZ4WANPN6VT7YGTK2SRMZG762KOVKJXHWIO4K57UBASO2FMNRET/transactions?order=desc&limit=50&include_failed=true |
| `tx/8d05f7e38ed616d215c19de99200a217f42b06d5f9fc00ba799fb083511ed4d6.json` | https://horizon.stellar.org/transactions/8d05f7e38ed616d215c19de99200a217f42b06d5f9fc00ba799fb083511ed4d6 |
| `tx/8d05f7e38ed616d215c19de99200a217f42b06d5f9fc00ba799fb083511ed4d6.operations.json` | https://horizon.stellar.org/transactions/8d05f7e38ed616d215c19de99200a217f42b06d5f9fc00ba799fb083511ed4d6/operations |
| `tx/5774d138e1939646abffa4ebbf355492dbf112285890b4faff53893e71728359.json` | https://horizon.stellar.org/transactions/5774d138e1939646abffa4ebbf355492dbf112285890b4faff53893e71728359 |
| `tx/5774d138e1939646abffa4ebbf355492dbf112285890b4faff53893e71728359.operations.json` | https://horizon.stellar.org/transactions/5774d138e1939646abffa4ebbf355492dbf112285890b4faff53893e71728359/operations |
| `tx/90deeecfc14b8c078b29a9256bc49a2b5d10813f783de9840ffbd82d5657cdcb.json` | https://horizon.stellar.org/transactions/90deeecfc14b8c078b29a9256bc49a2b5d10813f783de9840ffbd82d5657cdcb |
| `tx/90deeecfc14b8c078b29a9256bc49a2b5d10813f783de9840ffbd82d5657cdcb.operations.json` | https://horizon.stellar.org/transactions/90deeecfc14b8c078b29a9256bc49a2b5d10813f783de9840ffbd82d5657cdcb/operations |
