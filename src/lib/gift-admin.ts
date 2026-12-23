import type { UserRecord } from "./types";
import { optionalEnv } from "./env";
import { isAdmin } from "./leads";

// Password signup alone does not verify mailbox control. Pin an independently
// confirmed operator account, never an email supplied by a request.
export function giftAdmin(user: UserRecord) {
  return !user.deleted_at && !!user.id && isAdmin(user.email) && user.id === optionalEnv("GIFT_ADMIN_USER_ID");
}
