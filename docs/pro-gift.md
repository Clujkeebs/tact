# Administrator Pro gifts

One grant per registered password account on plain PostgreSQL. No checkout,
payment method, subscription, email, scheduled job or renewal is created.
The normal usage limits for Pro apply. No direct database command is needed.

## Enable a trusted operator

1. Sign in with an **existing** Tact account already authorized by the owner
   check or ADMIN_EMAILS. Open /admin/gifts. Local and Supabase stores cannot
   grant gifts. A normal API key, MCP login or GitHub access cannot grant one.
2. Password registration does not prove mailbox ownership. The service owner
   must independently confirm the administrator's account UUID using the
   existing trusted session. Set GIFT_ADMIN_USER_ID to that one ID in the
   server environment and roll out the config. Never trust a pasted ID from
   an unsolicited request. Missing or mismatched IDs fail closed. Removing
   the pin disables new actions without canceling existing gifts.
3. Verify the exact signup address and account with the requester privately.
   Enter the full address in Check account. Stop for any mismatch, absence,
   pending checkout, trial, billing history, admin recipient or prior gift.
   The lookup never creates accounts. Confirm identity and approval before
   selecting Grant three months. Keep the receipt ID in the private approval
   record. Never put addresses or IDs in public issues.
4. Check the account again. Verify the same receipt, start, expiry and
   effective Pro access. If a response was lost, check before retrying.
   No record of payment is created. Paid access takes precedence. The gift
   clock continues if the recipient independently buys a subscription.

The UTC end is three calendar months after the database grant time, clamped
to the target month's last day. At the exact end, the next account resolution
returns Free unless another independent entitlement applies. Revoke gift ends
the specified gift early and keeps it spent. Recheck the effective plan.
Grant and revocation actor IDs and times remain on the recipient row until
account deletion. The ticket identifies the original grant.

## Deployment and rollback

Use the existing migration runner before starting the new build. Migration
0015 adds nullable columns only. Old code ignores them. Verify health and
finish replacing old instances before enabling the operator. Never apply an
old draft migration manually. A code rollback leaves the columns intact but
old code ignores access and revocations until a compatible build returns.
Disable writes first. If gifts have been issued, prefer a compatible fix
forward to preserve access and deletion cleanup. Do not drop the columns,
clear audit history, adjust paid records or issue a duplicate as rollback.
