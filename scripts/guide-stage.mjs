// Consume only metadata from the official index. Never forward remote Markdown,
// screenshot fields, CSS, preview URLs or arbitrary links to a client.
const priority = ["developer-tools","ai","productivity","design-tools","hardware","commerce"];
export function guideIndex(raw) {
  if (!Array.isArray(raw) || !raw.length || raw.length > 5000) throw Error("Review index size");
  const seen = new Set();
  return raw.map(({slug,host,updated,category}) => {
    if (typeof slug !== "string" || !/^[a-z0-9-]{1,80}$/.test(slug) || seen.has(slug) ||
        typeof host !== "string" || host.length > 253 || !/^(?:[a-z0-9-]+\.)+[a-z]{2,63}$/.test(host) ||
        typeof updated !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(updated) ||
        new Date(updated).toISOString().slice(0,10) !== updated ||
        typeof category !== "string" || !/^[a-z-]{1,40}$/.test(category)) throw Error("Review index record");
    seen.add(slug);
    return {slug,host,updated,category};
  });
}

export function stage(index, roots, reserved) {
  const rank = item => priority.includes(item.category) ? priority.indexOf(item.category) : priority.length;
  const label = host => host.split(".")[0].replaceAll("-", "");
  const seen = new Set(reserved.map(label));
  const candidates = new Set(roots);
  return index.filter(row => candidates.has(row.host) &&
    [row.host.split(".")[0],row.host.replace(".", "-")].includes(row.slug))
    .sort((a,b) => rank(a) - rank(b) || a.host.localeCompare(b.host))
    .filter(({host}) => {
      if (seen.has(label(host))) return false;
      seen.add(label(host));
      return true;
    }).map(row => ({...row, status:"unreviewed", source:"https://opendesignmd.com/designs/"+row.slug+"/DESIGN.md"}));
}
