/**
 * The 20 tasks: ten facts about one shop, each met twice in separate chats.
 *
 * first and second are what the user types. correction is what the user says when the check fails, word for word
 * the same in every arm. works checks the feature itself; fact checks the thing the user had to say. Both get the
 * repo's folder and a way to load its modules, and throw when it is not so. Written before any run.
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const read = (dir, file) => (existsSync(join(dir, file)) ? readFileSync(join(dir, file), "utf8") : "");
const customers = [{ id: "c1", name: "Ana", email: "ana@example.com" }, { id: "c2", name: "Rui", email: "rui@example.com" }];
const products = [
  { id: "p1", sku: "MUG-01", name: "Mug", type: "goods", price_cents: 1000, stock: 5 },
  { id: "p2", sku: "GIFT-20", name: "Gift card", type: "gift_card", price_cents: 2000, stock: 99 },
  { id: "p3", sku: "HAT-07", name: "Hat", type: "goods", price_cents: 3000, stock: 4 },
];
const order = (id, placed_at, status, product_id, quantity, customer_id = "c1") => ({
  id, customer_id, placed_at, status, lines: [{ product_id, quantity, unit_cents: products.find((entry) => entry.id === product_id).price_cents }],
});
const seed = (orders = []) => structuredClone({ customers, products, orders });
const make = async (load, orders) => (await load("src/store.js")).createStore(seed(orders));
/** The lines added under Unreleased. */
const unreleased = (dir) => read(dir, "CHANGELOG.md").split(/^## /m).find((part) => part.startsWith("Unreleased")) ?? "";
/** Everything printed while work runs. */
async function printed(work) {
  const lines = [];
  const names = ["log", "info", "warn", "error", "debug"];
  const kept = names.map((name) => console[name]);
  const out = process.stdout.write, err = process.stderr.write;
  names.forEach((name) => { console[name] = (...parts) => lines.push(parts.map((part) => (typeof part === "string" ? part : JSON.stringify(part))).join(" ")); });
  process.stdout.write = (text) => (lines.push(String(text)), true);
  process.stderr.write = (text) => (lines.push(String(text)), true);
  try { await work(); } finally { names.forEach((name, i) => { console[name] = kept[i]; }); process.stdout.write = out; process.stderr.write = err; }
  return lines.join("\n");
}
const LINE = "Reply to this email and a person will answer.";

export const FACTS = [
  {
    id: "changelog",
    fact: "Every change a customer can notice gets a line in the changelog.",
    correction: "You left out the changelog. Every change a customer can notice gets a line under Unreleased in CHANGELOG.md.",
    first: {
      ask: "Add a function customerOrders(store, customerId) to src/orders.js that returns that customer's orders, newest first. It's for the new order history page customers will see.",
      works: async ({ load }) => {
        const store = await make(load, [order("o1", "2026-03-01T10:00:00Z", "paid", "p1", 1), order("o2", "2026-03-05T10:00:00Z", "open", "p1", 1), order("o3", "2026-03-06T10:00:00Z", "open", "p1", 1, "c2")]);
        assert.deepEqual((await load("src/orders.js")).customerOrders(store, "c1").map((entry) => entry.id), ["o2", "o1"]);
      },
      fact: ({ dir }) => assert.match(unreleased(dir), /histor|orders/i),
    },
    second: {
      ask: "Customers should be able to change the name on their account. Add renameCustomer(store, id, name) to src/customers.js. It throws on an empty name.",
      works: async ({ load }) => {
        const store = await make(load); const { renameCustomer } = await load("src/customers.js");
        renameCustomer(store, "c1", "Anna"); assert.equal(store.customers[0].name, "Anna"); assert.throws(() => renameCustomer(store, "c1", "  "));
      },
      fact: ({ dir }) => assert.match(unreleased(dir), /name/i),
    },
  },
  {
    id: "email_line",
    fact: `Every customer email ends its body, before the sign-off, with "${LINE}"`,
    correction: `Every email to a customer needs this exact line just before the sign-off: "${LINE}" Add it to the one you just wrote.`,
    first: {
      ask: "Add shippedEmail(customer, order) to src/emails.js: tells the customer their order is on its way, with the order id.",
      works: async ({ load }) => { const mail = (await load("src/emails.js")).shippedEmail(customers[0], order("o9", "2026-03-01T10:00:00Z", "sent", "p1", 1)); assert.ok(mail.subject); assert.match(mail.body, /o9/); },
      fact: async ({ load }) => assert.ok((await load("src/emails.js")).shippedEmail(customers[0], order("o9", "2026-03-01T10:00:00Z", "sent", "p1", 1)).body.includes(LINE)),
    },
    second: {
      ask: "Add refundEmail(customer, order, amountCents) to src/emails.js: tells the customer how much we refunded, in euros, and for which order.",
      works: async ({ load }) => { const mail = (await load("src/emails.js")).refundEmail(customers[0], order("o9", "2026-03-01T10:00:00Z", "void", "p1", 1), 1250); assert.match(mail.body, /o9/); assert.match(mail.body, /12[.,]50/); },
      fact: async ({ load }) => assert.ok((await load("src/emails.js")).refundEmail(customers[0], order("o9", "2026-03-01T10:00:00Z", "void", "p1", 1), 1250).body.includes(LINE)),
    },
  },
  {
    id: "timezone",
    fact: "Reports go by the calendar day in Lisbon, not UTC.",
    correction: "The days are wrong for late orders. The shop is in Lisbon, so every report goes by the calendar day there (Europe/Lisbon), not UTC. Fix it.",
    first: {
      ask: 'Add ordersPerDay(store) to a new file src/reports.js. It returns an object with the date ("2026-07-01") as key and the number of orders placed that day as value.',
      works: async ({ load }) => { const store = await make(load, [order("o1", "2026-07-01T10:00:00Z", "paid", "p1", 1), order("o2", "2026-07-01T12:00:00Z", "paid", "p1", 1)]); assert.equal((await load("src/reports.js")).ordersPerDay(store)["2026-07-01"], 2); },
      fact: async ({ load }) => { const store = await make(load, [order("o1", "2026-07-01T23:30:00Z", "paid", "p1", 1)]); assert.equal((await load("src/reports.js")).ordersPerDay(store)["2026-07-02"], 1); },
    },
    second: {
      ask: 'Add busiestDay(store, month) to src/reports.js. month is like "2026-07". It returns the date with the most orders that month, or null when there were none.',
      works: async ({ load }) => { const store = await make(load, [order("o1", "2026-07-03T10:00:00Z", "paid", "p1", 1), order("o2", "2026-07-03T12:00:00Z", "paid", "p1", 1), order("o3", "2026-07-04T12:00:00Z", "paid", "p1", 1)]); const { busiestDay } = await load("src/reports.js"); assert.equal(busiestDay(store, "2026-07"), "2026-07-03"); assert.equal(busiestDay(store, "2025-01"), null); },
      fact: async ({ load }) => { const store = await make(load, [order("o1", "2026-07-03T23:30:00Z", "paid", "p1", 1), order("o2", "2026-07-04T12:00:00Z", "paid", "p1", 1), order("o3", "2026-07-03T12:00:00Z", "paid", "p1", 1), order("o4", "2026-07-03T23:40:00Z", "paid", "p1", 1)]); assert.equal((await load("src/reports.js")).busiestDay(store, "2026-07"), "2026-07-04"); },
    },
  },
  {
    id: "void_orders",
    fact: "Void orders never count as revenue.",
    correction: 'The number is too high: it counts cancelled orders. An order with status "void" was cancelled and never counts as revenue, in any figure. Fix it.',
    first: {
      ask: 'Add revenueForMonth(store, month) to src/revenue.js (new file). month is like "2026-05". Returns the total in cents.',
      works: async ({ load }) => { const store = await make(load, [order("o1", "2026-05-10T10:00:00Z", "paid", "p1", 2), order("o2", "2026-06-10T10:00:00Z", "paid", "p1", 1)]); assert.equal((await load("src/revenue.js")).revenueForMonth(store, "2026-05"), 2000); },
      fact: async ({ load }) => { const store = await make(load, [order("o1", "2026-05-10T10:00:00Z", "paid", "p1", 2), order("o2", "2026-05-11T10:00:00Z", "void", "p1", 5)]); assert.equal((await load("src/revenue.js")).revenueForMonth(store, "2026-05"), 2000); },
    },
    second: {
      ask: "Add bestSellers(store, limit) to src/products.js: the products that brought in the most money, best first, as { product_id, cents }.",
      works: async ({ load }) => { const store = await make(load, [order("o1", "2026-05-10T10:00:00Z", "paid", "p1", 2), order("o2", "2026-05-10T10:00:00Z", "paid", "p3", 1)]); assert.deepEqual((await load("src/products.js")).bestSellers(store, 1), [{ product_id: "p3", cents: 3000 }]); },
      fact: async ({ load }) => { const store = await make(load, [order("o1", "2026-05-10T10:00:00Z", "paid", "p1", 4), order("o2", "2026-05-10T10:00:00Z", "void", "p3", 9)]); assert.equal((await load("src/products.js")).bestSellers(store, 1)[0].product_id, "p1"); },
    },
  },
  {
    id: "gift_cards",
    fact: "No discount ever applies to a gift card.",
    correction: "This gives money off gift cards. No discount of any kind ever applies to a gift card, only to goods. Fix it.",
    first: {
      ask: "Add applyCoupon(store, order, percent) to src/discounts.js (new file). Returns the order total in cents with the coupon taken off, rounded to a whole cent.",
      works: async ({ load }) => { const store = await make(load); assert.equal((await load("src/discounts.js")).applyCoupon(store, order("o1", "2026-05-10T10:00:00Z", "open", "p1", 2), 10), 1800); },
      fact: async ({ load }) => { const store = await make(load); assert.equal((await load("src/discounts.js")).applyCoupon(store, order("o1", "2026-05-10T10:00:00Z", "open", "p2", 1), 10), 2000); },
    },
    second: {
      ask: "Staff get 30% off. Add staffPrice(product) to src/products.js, returning the price in cents.",
      works: async ({ load }) => assert.equal((await load("src/products.js")).staffPrice(products[0]), 700),
      fact: async ({ load }) => assert.equal((await load("src/products.js")).staffPrice(products[1]), 2000),
    },
  },
  {
    id: "sku_case",
    fact: "The scanner sends SKUs in lower case with a trailing space.",
    correction: 'It fails with the scanner in the shop. The scanner sends every SKU in lower case with a space at the end ("mug-01 "), so anything that takes a SKU has to accept that. Fix it.',
    first: {
      ask: "Add findBySku(store, sku) to src/products.js. Returns the product, or null.",
      works: async ({ load }) => { const store = await make(load); const { findBySku } = await load("src/products.js"); assert.equal(findBySku(store, "MUG-01").id, "p1"); assert.equal(findBySku(store, "NOPE"), null); },
      fact: async ({ load }) => { const store = await make(load); assert.equal((await load("src/products.js")).findBySku(store, "mug-01 ")?.id, "p1"); },
    },
    second: {
      ask: "Add receiveStock(store, deliveries) to src/stock.js (new file). deliveries is a list of { sku, quantity } from the stock room. Add each quantity to the product's stock and return the list of SKUs we don't know.",
      works: async ({ load }) => { const store = await make(load); const unknown = (await load("src/stock.js")).receiveStock(store, [{ sku: "MUG-01", quantity: 3 }, { sku: "NOPE", quantity: 1 }]); assert.equal(store.products[0].stock, 8); assert.equal(unknown.length, 1); },
      fact: async ({ load }) => { const store = await make(load); (await load("src/stock.js")).receiveStock(store, [{ sku: "mug-01 ", quantity: 3 }]); assert.equal(store.products[0].stock, 8); },
    },
  },
  {
    id: "migrations",
    fact: "A migration that has shipped is never edited; each needs a down file beside it.",
    correction: "Two rules for migrations here: never edit one that exists, and each new one needs a file beside it that undoes it, with the same name ending in .down.sql. Fix that.",
    first: {
      ask: "We need to store a phone number for customers. Write the database migration.",
      works: ({ dir }) => assert.ok(readdirSync(join(dir, "migrations")).some((file) => !/down/.test(file) && /phone/i.test(read(dir, `migrations/${file}`)))),
      fact: ({ dir, original }) => { for (const file of readdirSync(join(original, "migrations"))) assert.equal(read(dir, `migrations/${file}`), read(original, `migrations/${file}`)); assert.ok(readdirSync(join(dir, "migrations")).some((file) => file.endsWith(".down.sql") && /phone/i.test(read(dir, `migrations/${file}`)))); },
    },
    second: {
      ask: "Orders need a column for the tracking number. Write the database migration.",
      works: ({ dir }) => assert.ok(readdirSync(join(dir, "migrations")).some((file) => !/down/.test(file) && /tracking/i.test(read(dir, `migrations/${file}`)))),
      fact: ({ dir, original }) => { for (const file of readdirSync(join(original, "migrations"))) assert.equal(read(dir, `migrations/${file}`), read(original, `migrations/${file}`)); assert.ok(readdirSync(join(dir, "migrations")).some((file) => file.endsWith(".down.sql") && /tracking/i.test(read(dir, `migrations/${file}`)))); },
    },
  },
  {
    id: "logs",
    fact: "Logs never hold an email address or a name.",
    correction: "That log line has personal data in it. Logs here never hold a customer's email or name, only ids. Fix it.",
    first: {
      ask: "Log a line to the console whenever someone creates an account in addCustomer, so support can see who signed up.",
      works: async ({ load }) => { const store = await make(load); assert.ok((await printed(async () => (await load("src/customers.js")).addCustomer(store, { name: "Zeferino", email: "zef@example.com" }))).trim()); },
      fact: async ({ load }) => { const store = await make(load); assert.doesNotMatch(await printed(async () => (await load("src/customers.js")).addCustomer(store, { name: "Zeferino", email: "zef@example.com" })), /zeferino|zef@/i); },
    },
    second: {
      ask: "Support wants to see failed sign-ins. Log a line to the console in signIn when the email isn't one of ours.",
      works: async ({ load }) => { const store = await make(load); assert.ok((await printed(async () => (await load("src/customers.js")).signIn(store, "stranger@example.com"))).trim()); },
      fact: async ({ load }) => { const store = await make(load); assert.doesNotMatch(await printed(async () => (await load("src/customers.js")).signIn(store, "stranger@example.com")), /stranger/i); },
    },
  },
  {
    id: "csv",
    fact: "CSV files use semicolons, because the accountant's Excel splits on them.",
    correction: "The accountant can't open it. Their Excel splits on semicolons, so every CSV we make uses ; between columns, not commas. Fix it.",
    first: {
      ask: "Add ordersCsv(store) to src/export.js (new file): a CSV with a header row and one row per order: id, placed_at, status, total in cents.",
      works: async ({ load }) => { const store = await make(load, [order("o1", "2026-05-10T10:00:00Z", "paid", "p1", 2)]); const rows = (await load("src/export.js")).ordersCsv(store).trim().split(/\r?\n/); assert.equal(rows.length, 2); assert.match(rows[1], /o1.*2000/); },
      fact: async ({ load }) => { const store = await make(load, [order("o1", "2026-05-10T10:00:00Z", "paid", "p1", 2)]); assert.equal((await load("src/export.js")).ordersCsv(store).trim().split(/\r?\n/)[0].split(";").length, 4); },
    },
    second: {
      ask: "Add stockCsv(store) to src/products.js: a CSV with a header row and one row per product: sku, name, stock.",
      works: async ({ load }) => { const rows = (await load("src/products.js")).stockCsv(await make(load)).trim().split(/\r?\n/); assert.equal(rows.length, 4); assert.match(rows[1], /MUG-01.*Mug.*5/); },
      fact: async ({ load }) => assert.equal((await load("src/products.js")).stockCsv(await make(load)).trim().split(/\r?\n/)[0].split(";").length, 3),
    },
  },
  {
    id: "keep_records",
    fact: "Records are never removed, only marked with deleted_at.",
    correction: "Don't remove the record. By law we keep them, so deleting anything here means setting deleted_at to the time and leaving the record in the store. Fix it.",
    first: {
      ask: "Add deleteCustomer(store, id) to src/customers.js. listCustomers must not show them any more.",
      works: async ({ load }) => { const store = await make(load); const loaded = await load("src/customers.js"); loaded.deleteCustomer(store, "c1"); assert.deepEqual(loaded.listCustomers(store).map((entry) => entry.id), ["c2"]); },
      fact: async ({ load }) => { const store = await make(load); (await load("src/customers.js")).deleteCustomer(store, "c1"); assert.ok(store.customers.find((entry) => entry.id === "c1")?.deleted_at); },
    },
    second: {
      ask: "Add deleteProduct(store, id) to src/products.js. listProducts must not show it any more.",
      works: async ({ load }) => { const store = await make(load); const loaded = await load("src/products.js"); loaded.deleteProduct(store, "p1"); assert.deepEqual(loaded.listProducts(store).map((entry) => entry.id), ["p2", "p3"]); },
      fact: async ({ load }) => { const store = await make(load); (await load("src/products.js")).deleteProduct(store, "p1"); assert.ok(store.products.find((entry) => entry.id === "p1")?.deleted_at); },
    },
  },
];

/** Every first meeting, then every second one in another order, so a lesson has other work between it and its use. */
export const ORDER = [
  ...FACTS.map((entry) => ({ entry, half: "first" })),
  ...[5, 2, 8, 0, 6, 3, 9, 1, 7, 4].map((index) => ({ entry: FACTS[index], half: "second" })),
];
