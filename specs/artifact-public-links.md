---
summary: Public links to Files. Opt-in, unguessable `/f/<token>` URLs anyone outside the Server can open or embed, with their lifecycle, serving and security headers, and surfaces.
read_when:
  - changing Files public links, the `/f/<token>` route, or `haus drive share`
  - changing how Files bytes are served outside Server membership
  - changing artifact deletion, retention, or moves in a way that could break a public link
---

# Files public links

A public link lets people and tools outside the Server see one file in Files, for example in a
GitHub issue, Slack, or a browser. Everything else in Files stays membership-gated
([Files](../docs/api/artifacts.md)).

## Contract

- **Opt-in per file.** Any member or Agent who can read a file may create its link. Creating one
  that exists returns it.
- **Unguessable.** `https://<app origin>/f/<token>`, where the token is 24 random bytes in base64url
  and unrelated to any id. In production the Server serves the App, so this is a Server route; the
  dev website proxies `/f/` to the Server.
- **Follows the file.** The link serves the current revision and survives moves and renames.
- **Ends with the file.** Disabling the link, deleting the file, or deleting the Server makes the
  token 404 at once. Re-enabling issues a new token; an old token never returns. Retention never
  prunes a current revision.
- **Disabling** is for the link's creator or a human Owner or Admin.
- Storage is four columns on `artifacts` (`public_token` and its creator and time), all null
  together (`artifacts_public_link_shape`).

## Serving

`GET /f/<token>` (`apps/server/src/artifacts/public-route.ts`) streams the current revision. There
is no HTML page, listing, or other route under `/f/` except `/f/<token>/thumbnail`, a raster
image's WebP thumbnail. Every miss (unknown, disabled, deleted, malformed, still uploading) is the
same bare 404. `HEAD` answers headers without reading storage. Range requests are not supported.

The served type comes from the stored content type, never sniffed and never HTML:

| Stored type | Served as | Disposition |
| --- | --- | --- |
| PNG, JPEG, GIF, WebP, AVIF, SVG | itself | inline |
| PDF | `application/pdf` | inline |
| audio or video the App previews | itself | inline |
| `text/*` (HTML included), JSON, XML, YAML, CSV, Markdown | `text/plain; charset=utf-8` | inline |
| anything else | `application/octet-stream` | attachment |

Every response carries `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, and
`Cross-Origin-Resource-Policy: cross-origin`. Every response but a PDF carries
`Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; sandbox`, so an SVG opened
top-level runs no script on the App origin; browser PDF viewers refuse to render under a CSP.
Caching is `public, max-age=60` with the revision SHA-256 as a strong `ETag`, so a revoked link may
live in a shared cache for at most a minute.

No OpenGraph page exists. Serving user content as HTML on the App origin is never allowed.

## Surfaces

- **App.** The file row and viewer menus offer Copy public link and, for those allowed, Disable
  public link. A public file shows a globe mark. tRPC: `artifact.publicLink`, `artifact.share`,
  `artifact.unshare`, and `public_links` on `artifact.list` pages.
- **Agents.** `haus drive share <id|link|path>` prints `{ artifact_id, url }`; `--disable` disables
  it (`POST /api/agent/artifacts/:id/public-link[/disable]`).
- **Events.** Creating or disabling a link publishes `artifact.onUpdated`.
