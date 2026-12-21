import catalog from "../../data/optional-recommendations.json";

/** Offline lookup. No installation, execution, tracking or access check. */
export function optionalRecommendations(task: string | readonly string[]) {
  const tasks = typeof task === "string" ? [task] : task;
  const matches = new Set<typeof catalog[number]>();
  for (const key of tasks) {
    for (const item of catalog) {
      if (item.usage === "recommend-link" && item.tasks.includes(key)) matches.add(item);
      if (matches.size === 3) break;
    }
    if (matches.size === 3) break;
  }
  return [...matches]
    .map(item => ({
      ...item,
      tasks: [...item.tasks],
      licenseUrl: `${item.upstream}/blob/${item.revision}/${item.licensePath}`,
    }));
}
