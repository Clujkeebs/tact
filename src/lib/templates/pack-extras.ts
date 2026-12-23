import { EXTRAS_A } from "./pack-extras-a";
import { EXTRAS_B } from "./pack-extras-b";
import { EXTRAS_C } from "./pack-extras-c";
import type { PackExtra } from "./pack-extra-types";

export type { HeadKind, PackExtra } from "./pack-extra-types";

/** Every content pack's page-kind copy, keyed by pack id. A pack without an entry fails at import, not on a visitor's screen. */
export const PACK_EXTRAS: Record<string, PackExtra> = { ...EXTRAS_A, ...EXTRAS_B, ...EXTRAS_C };
