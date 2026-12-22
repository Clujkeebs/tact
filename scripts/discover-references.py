"""Offline discovery only. Never fetch candidates or write the public registry."""
import argparse
import csv
import hashlib
import io
import json
import re
import subprocess
import zipfile
from collections import Counter
from pathlib import Path

ROR = '7811484f69ecc2db94d1ecf2f74a7a6e82d0103722295c36094cda9c996392e8'
GOV = '240ab304594ba4800014513457bf54815cbd58d1cf384b2c7bf4affe72e819db'
ROOT = Path(__file__).resolve().parents[1]


def pinned(path, digest, limit):
    if not path.is_file() or path.stat().st_size > limit:
        raise ValueError("Expected a bounded regular file")
    raw = path.read_bytes()
    if hashlib.sha256(raw).hexdigest() != digest:
        raise ValueError("Source changed. Review rights, format and digest before updating.")
    return io.BytesIO(raw)


def read_rows(ror, gov):
    with zipfile.ZipFile(pinned(ror, ROR, 42_000_000)) as archive:
        with archive.open('v2.17-2026-12-14-ror-data.csv') as data:
            for row in csv.DictReader(io.TextIOWrapper(data, encoding='utf8')):
                yield ('ROR', row['status'] == 'active', row['links.type.website'],
                       row['names.types.ror_display'], row['locations.geonames_details.country_code'],
                       row['types'], row['id'])
    for row in csv.DictReader(io.TextIOWrapper(pinned(gov, GOV, 5_000_000), encoding='utf8')):
        # Registration alone says nothing about a working website. Discard contact fields.
        yield ('CISA', True, 'https://' + row['Domain name'].lower(), row['Organization name'],
               'US', row['Domain type'], row['Domain name'])


def key(name):
    return ''.join(c for c in name.casefold() if c.isalnum())


def screen(rows, live):
    counts, candidates, occupied = Counter(), [], set()
    for site in live:
        occupied.add('org:' + key(site['name']))
        for domain in [site['canonical'], *site['aliases']]:
            occupied.add(key(domain.split('.')[0]))
    for provider, active, url, org, country, sector, source_id in rows:
        counts[provider] += 1
        if not active:
            counts['inactive'] += 1
            continue
        match = re.fullmatch(r'https://(?:www\.)?([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.[a-z]{2,63})/?', url.lower())
        if not match or not key(org) or not re.fullmatch('[A-Z]{2}', country):
            counts['complex_or_incomplete'] += 1
            continue
        candidates.append((match[1], provider, country, sector, source_id, key(org)))
    # Apply the same ICANN suffix rules as reference-inventory.mjs. No URLs reach a shell.
    valid = subprocess.run(['node', '-e', """
      const { getDomain } = require('tldts-icann');
      const roots = JSON.parse(require('node:fs').readFileSync(0, 'utf8'));
      console.log(JSON.stringify(roots.filter(host => getDomain(host) === host)));
    """], input=json.dumps(sorted({r[0] for r in candidates})), text=True,
        capture_output=True, cwd=ROOT, check=True, timeout=60)
    domains = set(json.loads(valid.stdout))
    # Join all known names before selecting a representative. Otherwise excluding
    # a live domain can free its upstream organization name for another alias.
    parent = {}

    def representative(x):
        while x in parent:
            x = parent[x]
        return x

    eligible = []
    for row in candidates:
        root, org = row[0], row[-1]
        if root not in domains:
            counts['suffix'] += 1
            continue
        a, b = representative(key(root.split('.')[0])), representative('org:' + org)
        if a != b:
            parent[b] = a
        eligible.append(row)
    occupied = {representative(k) for k in occupied}
    seen, pool = set(), []
    for root, provider, country, sector, source_id, org in eligible:
        group = representative('org:' + org)
        if group in occupied:
            counts['live_overlap'] += 1
        elif group in seen:
            counts['duplicate'] += 1
        else:
            seen.add(group)
            pool.append((root, provider, country, sector, source_id))
    return counts, sorted(pool)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('ror', type=Path)
    parser.add_argument('gov', type=Path)
    parser.add_argument('--country')
    parser.add_argument('--sector')
    parser.add_argument('--page', type=int, default=1)
    args = parser.parse_args()
    if args.page < 1:
        parser.error("page must be positive")
    live = [row for f in sorted((ROOT / 'src/data/references').glob('*.json'))
            for row in json.loads(f.read_text(encoding='utf8'))]
    links = json.loads((ROOT / 'src/data/explore-sites.json').read_text(encoding='utf8'))
    reserved = [dict(name=item['name'], canonical=item['root'], aliases=[]) for item in links]
    counts, pool = screen(read_rows(args.ror, args.gov), live + reserved)
    selected = [r for r in pool if (not args.country or r[2] == args.country)
                and (not args.sector or r[3] == args.sector)]
    start = (args.page - 1) * 25
    print(json.dumps(dict(counts=counts, live=len(live), link_reservations=len(links), discovery_only=len(pool),
                          countries=len({r[2] for r in pool}), by_source=Counter(r[1] for r in pool),
                          sectors=Counter(r[3] for r in pool).most_common(12),
                          matching=len(selected), unverified=selected[start:start+25])))


if __name__ == '__main__':
    main()
