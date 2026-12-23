# Harbour shop

Order handling for a small online shop. Plain Node, no dependencies.

- `src/store.js` holds the data in memory: customers, products, orders.
- `src/orders.js`, `src/products.js`, `src/customers.js` are the operations.
- `src/emails.js` builds the emails customers get.
- `migrations/` holds the SQL the real database runs, in order.
- `npm test` runs the tests.

Money is in whole cents. Times are ISO strings in UTC.
