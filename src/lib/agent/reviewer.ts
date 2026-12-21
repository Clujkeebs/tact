import { z } from "zod";

export const alias = z.string().regex(/^[a-z][a-z0-9_-]{1,31}$/);
export function separateReviewer({ author, reviewer }: { author: string; reviewer: string }) {
  return author !== reviewer;
}
