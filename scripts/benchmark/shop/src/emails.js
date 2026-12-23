/** Each email is { subject, body }, plain text. */
export function welcomeEmail(customer) {
  return { subject: "Welcome to Harbour", body: `Hi ${customer.name},\n\nYour account is ready.\n\nThe Harbour team` };
}
