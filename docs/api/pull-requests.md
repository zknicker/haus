---
summary: The `pullRequest` tRPC procedures. `get` reads one pull request live from GitHub through the Server's App installation, and `merge` merges the commit a person was looking at.
read_when:
  - calling or changing `pullRequest.get` or `pullRequest.merge`
  - changing how the Server asks GitHub for a pull request, its checks, comments, files or mergeability
---

# Pull requests API

Both procedures run for an active member of `serverId`. A pull request is named by `repository`
(`owner/name`) and `number`. Schemas are in `packages/haus-api/src/pull-request-page.ts`, procedures in
`apps/server/src/haus-api/pull-request/`, and the GitHub reads in `apps/server/src/github/pull-request-*.ts`.

| Procedure | Input | Result |
| --- | --- | --- |
| `pullRequest.get` (query) | `pullRequestKeyInputSchema` | `{ kind: 'page', page }`, or `{ kind: 'unavailable', reason }` with `no-access` when no installation of this Server reaches the repository and `not-found` when GitHub has no such pull request |
| `pullRequest.merge` | `pullRequestMergeInputSchema`: the key, `headSha`, `method` | `{ kind: 'merged' }`, `{ kind: 'head-moved' }` when the branch is no longer at `headSha`, or `{ kind: 'refused', reason }` with a sentence to show the person |

An outage is `BAD_GATEWAY github_unavailable`, as on the [`github` router](connections.md#github-installations).

- **Tokens**: `get` uses an installation token for that one repository with read permissions only.
  `merge` uses a separate one with `contents: write`. GitHub refuses a token for a repository outside
  the installation, so a public one there answers `no-access`. Merge methods come from GraphQL,
  because REST hides them from a read-only token.
- **`missing`** names the parts, `checks`, `comments` or `files`, that GitHub did not send in full.
  The rest of the page is still there. With checks missing, `reading.checks` is `unknown` unless one
  is known to fail. Only a failed read of the pull request itself fails the page.
- **HTML**: `bodyHtml` is GitHub's own rendering, so private pictures carry signed links that work
  without a GitHub session for a few minutes. It is other people's HTML. The App sanitizes it before
  it renders. Pictures load only from absolute `https` addresses and send no referrer. Recordings load
  only from GitHub.
- **`comments`** come from the newest 200 of each kind: plain comments, comments on lines, and reviews.
  `commentsTruncated` says GitHub has older ones.
- **`mergeability`**: `ready` with the methods the repository allows, `blocked` with a sentence,
  `conflicts`, `checking` while GitHub works it out, and `settled` once merged or closed. GitHub sends
  no event when `checking` ends, so the App reads again every 2 seconds, at most 5 times.
- **`files[].patch`** is null for binary files and for patches over 200,000 characters.
  `filesTruncated` says GitHub has more files than the page lists.
- **`previewUrl`** is the address of the newest successful deployment of the head commit. It comes from
  the stored reading, so it is null for a pull request that no Task holds and for a deployment that
  finished before its address was stored.
- **`tasks`** are the Tasks that hold the pull request. `chatId` is null for a Task with no Chat.

`merge` sends `headSha` to GitHub, which refuses when the branch has moved. A merge asks for a fresh
reading at once, so Task rows and Issue pages follow. No Agent route or tool merges.
