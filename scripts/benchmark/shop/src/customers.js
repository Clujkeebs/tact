/** A customer: { id, name, email }. */
export function addCustomer(store, { name, email }) {
  const created = { id: `c${store.customers.length + 1}`, name, email };
  store.customers.push(created);
  return created;
}

export const listCustomers = (store) => store.customers;

/** True when the email belongs to a customer. */
export function signIn(store, email) {
  return store.customers.some((customer) => customer.email === email);
}
