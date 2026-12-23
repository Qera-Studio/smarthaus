#!/bin/bash
# Row 9: compare the zone Cloudflare imported against the live one, before the
# nameservers move. Run it once Cloudflare shows the zone's two nameservers:
#
#   bash scripts/dns-import-check.sh <one of Cloudflare's assigned nameservers>
#   e.g. bash scripts/dns-import-check.sh ada.ns.cloudflare.com
#
# Read-only: dig queries only. Exit 0 means every record matches.
#
# THE TWO RULES, BEFORE ANYTHING ELSE
# 1. Every record is DNS only (grey cloud). The apex and www stay pointed at
#    Vercel, DNS only, until the cutover (row 43) moves them to the Worker.
#    A proxied `send` CNAME hides Resend's MX and SPF behind it and breaks the
#    lead emails; a proxied apex or www answers with Cloudflare's addresses.
# 2. The DKIM selectors are google._domainkey and resend._domainkey. A scan
#    cannot guess a selector, so Cloudflare's import usually misses both: add
#    them by hand, copying the value from the old zone in full.
# Also keep the google-site-verification TXT: without it Search Console loses
# its verification.

NEW=${1:?usage: bash scripts/dns-import-check.sh <cloudflare nameserver>}
OLD=ns1.etisalatdomains.ae
D=smarthaus.ae

RECORDS="
$D A
$D AAAA
$D MX
$D TXT
$D CAA
www.$D CNAME
send.$D CNAME
_dmarc.$D TXT
google._domainkey.$D TXT
resend._domainkey.$D TXT
"

# A long TXT comes split into quoted pieces, and each server may cut it at a
# different place, so compare it with the quotes and the gaps between them
# taken out.
ask() { dig +short +norecurse @"$1" "$2" "$3" | tr -d '" ' | sort | paste -sd'|' -; }

fail=0
while read -r name type; do
  [ -z "$name" ] && continue
  old=$(ask "$OLD" "$name" "$type")
  new=$(ask "$NEW" "$name" "$type")
  if [ "$old" = "$new" ]; then
    printf 'ok    %-32s %-5s %s\n' "$name" "$type" "${old:-(none, as today)}" | cut -c1-110
  else
    fail=1
    printf 'FAIL  %-32s %-5s\n      today:      %s\n      cloudflare: %s\n' \
      "$name" "$type" "${old:-(none)}" "${new:-(none: missing, or proxied)}"
  fi
done <<< "$RECORDS"

# A proxied CNAME answers an A query with Cloudflare's own addresses.
for name in www.$D send.$D; do
  if [ -z "$(ask "$NEW" "$name" CNAME)" ] && [ -n "$(ask "$NEW" "$name" A)" ]; then
    fail=1; echo "FAIL  $name is proxied: switch it to DNS only"
  fi
done

[ $fail = 0 ] && echo "All records match. Safe to switch the nameservers at Etisalat." \
              || echo "Fix the FAIL lines in Cloudflare, then run this again."
exit $fail
