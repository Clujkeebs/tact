/** Everything the shop knows, in memory. Tests build their own. */
export function createStore(seed = {}) {
  return {
    customers: structuredClone(seed.customers ?? []),
    products: structuredClone(seed.products ?? []),
    orders: structuredClone(seed.orders ?? []),
  };
}
