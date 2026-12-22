/**
 * An order: { id, customer_id, placed_at, status, lines: [{ product_id, quantity, unit_cents }] }
 * status is one of "open", "paid", "sent", "void".
 */
export function placeOrder(store, { customer_id, lines, placed_at = new Date().toISOString() }) {
  if (!store.customers.some((customer) => customer.id === customer_id)) throw new Error("Unknown customer");
  if (!lines?.length) throw new Error("An order needs at least one line");
  const priced = lines.map(({ product_id, quantity }) => {
    const product = store.products.find((entry) => entry.id === product_id);
    if (!product) throw new Error("Unknown product");
    return { product_id, quantity, unit_cents: product.price_cents };
  });
  const order = { id: `o${store.orders.length + 1}`, customer_id, placed_at, status: "open", lines: priced };
  store.orders.push(order);
  return order;
}

export const orderTotal = (order) => order.lines.reduce((sum, line) => sum + line.quantity * line.unit_cents, 0);

export function setStatus(store, id, status) {
  const order = store.orders.find((entry) => entry.id === id);
  if (!order) throw new Error("Unknown order");
  order.status = status;
  return order;
}
