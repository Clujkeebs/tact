type GuideMetadata = { slug: string; host: string; updated: string; category: string };
export function guideIndex(raw: unknown): GuideMetadata[];
export function stage(index: GuideMetadata[], roots: string[], reserved: string[]):
  Array<GuideMetadata & { status: "unreviewed"; source: string }>;
