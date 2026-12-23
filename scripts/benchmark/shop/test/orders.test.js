import assert from "node:assert/strict";
import { test } from "node:test";
import { createStore } from "../src/store.js";
import { orderTotal, placeOrder } from "../src/orders.js";

test("an order takes its prices from the products", () => {
  const store = createStore({ customers: [{ id: "c1", name: "Ana", email: "ana@example.com" }], products: [{ id: "p1", sku: "MUG-01", name: "Mug", type: "goods", price_cents: 1200, stock: 5 }] });
  const order = placeOrder(store, { customer_id: "c1", lines: [{ product_id: "p1", quantity: 2 }] });
  assert.equal(orderTotal(order), 2400);
});
