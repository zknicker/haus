---
summary: Haus external identities. The canonical origin, app bundle ids, Apple listing, Cloudflare account, zone, nameservers, and tunnel, and the release and support hosts.
read_when:
  - changing the canonical origin, bundle ids, DNS, or the Cloudflare tunnel
  - looking up a Haus external identity for an operations task
---

# Haus identities

The product is Haus and its canonical origin is `https://haus.chat`. The main app stays at the
apex. Maintained source, packages, environment variables, wire contracts, and resources use Haus.

| Identity | Value |
| --- | --- |
| Desktop bundle | `chat.haus.desktop` |
| iPhone bundle | `chat.haus.ios`, team prefix `XJ8RZZT99R`, with Associated Domains |
| Apple listing | Haus Chat, Apple ID `6810799017`; Haus Internal distributes TestFlight builds |
| Cloudflare account | `724dcbc66c598aceef727137229485f3` |
| Haus zone | `c359f6184bdf7b405b2751835cf98802`, nameservers `ajay.ns.cloudflare.com` and `paislee.ns.cloudflare.com` |
| Application tunnel | `401d3f59-5e0a-43e8-bd1a-b29237e9cc74` |
| Public homepage | `https://haus.chat/about/`, served by the static haus-about Worker |
| Releases | `releases.haus.chat` serves release descriptors and downloads |
| Support | `support@haus.chat`, forwarded through Cloudflare Email Routing |
