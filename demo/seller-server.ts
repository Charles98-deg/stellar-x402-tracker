// A paid API on Stellar testnet: GET /weather costs $0.01 of testnet USDC.
import { HTTPFacilitatorClient } from "@x402/core/server";
import { paymentMiddlewareFromConfig } from "@x402/express";
import { ExactStellarScheme } from "@x402/stellar/exact/server";
import express from "express";
import { FACILITATOR_URL, NETWORK, payToAddress, PORT, PRICE, ROUTE } from "./lib.js";

const payTo = payToAddress(process.env["DEMO_PAYTO_PUBLIC"]);
const app = express();

app.use(
  paymentMiddlewareFromConfig(
    { [`GET ${ROUTE}`]: { accepts: { scheme: "exact", price: PRICE, network: NETWORK, payTo } } },
    new HTTPFacilitatorClient({ url: FACILITATOR_URL }),
    [{ network: NETWORK, server: new ExactStellarScheme() }],
  ),
);
app.get(ROUTE, (_request, response) => {
  response.json({ city: "Calabar", forecast: "demo data, not a real forecast" });
});

app.listen(PORT, "127.0.0.1", () => {
  console.log(`testnet seller listening on http://127.0.0.1:${PORT}${ROUTE}`);
});
