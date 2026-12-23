/** A product: { id, sku, name, type, price_cents, stock }. type is "goods" or "gift_card". */
export function addProduct(store, product) {
  if (store.products.some((entry) => entry.sku === product.sku)) throw new Error("That SKU is taken");
  const created = { id: `p${store.products.length + 1}`, type: "goods", stock: 0, ...product };
  store.products.push(created);
  return created;
}

export const listProducts = (store) => store.products;
