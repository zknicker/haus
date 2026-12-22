---
status: accepted
summary: GitHub, Repositories and Devices each own one fact. GitHub (the Server's Haus GitHub App, its installations and its connection) is about access and has its own Haus → GitHub settings page instead of a Captain connection. Repositories is the Server's list of `owner/name`, added by Owners and Admins by name from a picker of what the App reaches, with no Device involved. Devices is where repos live on each Mac: one Repos folder per Device where Haus clones, plus optional linked checkouts found by scanning a folder, which can be re-pointed or unlinked. `haus repo checkout` and a Task's opening checkout work for any repo on the Server's list on any Device the agent may use, cloning it once into the Device's Repos folder as the Haus GitHub App when the Device has no folder for it. Amends ADR 0060 and ADR 0045. Accepted 2026-11-30.
read_when:
  - changing how a repo joins or leaves the Server's list, or the Add repository picker
  - changing a Device's Repos folder, linked checkouts, the Link checkouts scan, or Change folder
  - changing what `haus repo checkout` or a Task's opening checkout does when the Device has no folder for the repo
  - changing the `repo-checkout` invocation's source, the clone it reports, or the `repo-folder-request` operations
  - changing where GitHub lives in Settings, the Repositories banner, or what `repo.list` and `repo.access` each carry
  - changing `haus-computer repo` (`add`, `list`, `remove`, `scan`, `folder`)
---

# ADR 0064: Repos Are Added by Name and Cloned When Needed

## Status

Accepted 2026-11-30. Not yet implemented. Amends
[ADR 0060](0060-repos-belong-to-the-server-and-agents-work-in-worktrees.md) decisions 2, 3 and 5
and [ADR 0045](0045-github-is-a-built-in-connection.md) (GitHub's settings home).

Amended 2026-11-30: the Server's list has no page of its own. Haus → GitHub shows it, one section
per organization the App is installed on, and the Repositories route redirects there
([GitHub App connection](../../specs/github-app-connection.md#repo-access)). Where a repo lives
stays on each Device's page.

Amended 2026-12-22: `repo.list` answers from the database alone. What GitHub says is `repo.access`,
and what a Device's folders hold is `computer.repoFolderStates`, so no list waits on either.

## Context

- **JOYH-5.** Forge started a crew Task with `--repo merchbaseco/merchbase-fulfillment` on the Mac
  mini. The mini had no repo folders and nothing clones a missing repo (Workers did, deleted in
  #510), so the checkout failed and the Task pinged Zach. The Server lists 16 repos, and only
  `zknicker/haus` has a folder, on the MacBook.
- **Settings spread GitHub over three pages**: Captains → Git, Captains → Connections and
  Haus → Repositories. "Add repository" really means "point at a folder on one Device", a folder
  cannot be re-pointed, and one Server-wide problem shows as a button on every repo row.
- **ADR 0060 decision 5 refused to clone** because the clone used the machine's own login, so any
  member could have an Agent clone any private repo that login reads. Since slice C, every git
  call an Agent makes reaches GitHub only as the Server's Haus GitHub App through the Computer's
  credential helper, so a clone can use the App too.

## Decision

Each fact has one home.

1. **GitHub is about access.** One Haus GitHub App per Server, its installations per GitHub
   account, and the connection. It gates clone, fetch, push and pull requests for Captains and
   Tasks alike. It is a Haus-level setting, not a Captain connection:
   - **Haus → GitHub** is a new settings page: connection status (connect, reconnect, disconnect),
     the App's installations by account with "Install on another GitHub account", bind and unbind
     as today, and the Server-wide problems. Today's
     `features/settings/connections/built-in/github/*` UI moves there.
   - Captains → Connections lists MCP connections only. A Project's grant of GitHub's hosted MCP
     tools stays where Project connections are granted today.
   - Captains → Git keeps the branch prefix and commit author, and its "Haus GitHub App" row links
     to Haus → GitHub.

2. **Repositories is what Haus knows.** The Server's list of GitHub `owner/name` stays
   Server-wide, not per Project. Owners and Admins add a repo by name from a picker of what the
   App's live installations reach (`repo.reachable`, read with installation tokens, not the
   connected person's own view), with no Device involved, and remove one (`repo.remove`). Adding
   reads the repo on GitHub as the owner's installation and refuses one it cannot read, so a typo
   adds nothing, even on an all-repositories installation. Removing takes the repo and every
   Device's folder record for it off the list and leaves files on disk. It never contacts a Device,
   so it neither waits for an offline one nor checks for Haus worktrees; a Task already working in
   the repo keeps its worktree, and its next checkout or git credential request is refused until
   the repo is added again. The page shows one banner for Server-wide problems (GitHub not connected, no
   installation, the App cannot reach K repos, GitHub unavailable), a subtitle per row naming the
   Devices that hold it or "cloned when needed", and a chip only on a repo with its own problem.
   No row has a Connect button.

3. **Devices is where repos live.** A Device's folders are of two kinds: `linked`, a person's own
   checkout, and `haus-clone`, a clone Haus made. The stored encoding stays
   `added_by_user_id is null` for a Haus clone; the contract carries the kind.
   - **Repos folder.** One per Device, where Haus clones a repo it needs. The default is
     `<dataRoot>/servers/<serverId>/repos` (today's `reposRoot`), which the Computer reports in its
     inventory. The attacher can choose another; the online Computer creates it if needed and
     checks it is writable. The Server holds the choice and sends it with each clone. A change
     applies to new clones only; existing clones stay where they are and keep working. Worktrees
     stay at `<dataRoot>/servers/<serverId>/worktrees/...`.
   - **Linked checkouts.** Optional. The attacher scans a folder (the folder itself, or its child
     folders), sees each GitHub checkout with its repo, whether it is on the Server, and this
     Device's folder for that repo, and links the ones they pick. Linking a checkout of a repo not
     on the Server adds the repo when the attacher is an Owner or Admin, and refuses it otherwise.
     A linked folder can be re-pointed (Change folder), which needs the same repo at the new path,
     or unlinked. Re-pointing, unlinking and removing a clone refuse while a Haus worktree of the
     folder exists, naming them. Unlinking leaves the checkout's files alone. Removing a clone
     deletes its files on the online Device, but only the folder the Server recorded as that
     Device's Haus clone, when it is a checkout of that repo of its own whose path ends in
     `<owner>/<name>`. A clone made under an earlier chosen Repos folder is removable too, since
     a Repos folder change applies to new clones only. Anything else stays on disk and the record
     stays. The next checkout clones again.
   - The Device page's Repositories section replaces Folders: the Repos folder row (path,
     Change…, Use default), each folder with its kind, path and a state chip when missing or of
     another origin, a ••• menu (Change folder… for linked, Copy path, Unlink or Remove clone),
     and Link checkouts… in the header.

4. **Clone when needed.** `haus repo checkout`, and the checkout at Task start
   (`apps/runner/src/turn/task-opening.ts`), work for any repo on the Server's list on any Device
   the agent may use. The Server's gate sends the `repo-checkout` invocation a source: the
   Device's folder for the repo, or a clone into its Repos folder. With no folder, the Computer
   clones the repo into `<reposFolder>/<owner>/<name>` with the Haus GitHub App's credentials
   (the helper fetch already uses), or reuses a clone already there, then makes the worktree as
   today. Its result reports the clone, and the Server records it as that Device's `haus-clone`
   folder before answering the runner. One clone per repo per Device serves every later agent and
   Task, and concurrent first checkouts of one repo on one Device never race: one clones, the
   others wait and reuse it. The credential helper's gate becomes "on the Server's list" instead
   of "has a folder". A failed clone says why in the checkout's text, for example that the App
   cannot reach the repo. A repo not on the Server's list refuses and says an Owner or Admin adds
   it under Haus → Repositories.

5. **Agents.** `haus repo list` is the Server's list, each with the Devices that hold it.
   `haus task start --repo` accepts any repo on it.

6. **`haus-computer repo`** keeps `add <path>`, `list` and `remove <owner/name>`, and gains
   `scan <path>` (the checkouts found, with their standing) and `folder [<path> | --default]`
   (show or set the Repos folder). The CLI reads the machine itself and calls the Server as the
   signed-in person.

## Considered and rejected

- **Per-Project repo lists.** Zach's call: repos stay Server-wide.
- **Cloning with the machine's own login**, as Workers did. Any member could reach any private
  repo that login reads. The App's installation selection bounds what Haus clones.
- **Moving existing clones when the Repos folder changes.** Worktrees point into them; a move
  breaks every worktree for no gain.
- **Members adding repos by linking a checkout.** The list is what Owners and Admins curate; a
  member's checkout of an unlisted repo is refused with that reason.

## Consequences

- ADR 0060 decision 2 (a repo joins the list only after a folder add or clone): a repo joins when
  an Owner or Admin adds it by name, or links a checkout of it. Decision 3 (folders are added by
  the attacher): folders are linked checkouts or Haus clones, and a linked one can be re-pointed.
  Decision 5 (checkout only where a folder exists, never cloning): checkout clones into the
  Repos folder as the Haus GitHub App when needed.
- ADR 0045: GitHub's settings home is Haus → GitHub, not Captains → Connections.
- `computer.addRepoFolder` and `computer.repoFolders` are replaced by `computer.linkRepoFolders`
  and `computer.repos`; the old add-folder dialog is deleted. The Computer protocol version
  bumps; Computers are upgraded right after deploy.
- The Repos folder is a checked-in migration (a nullable path on the Device). No compatibility or
  migration code; production cleanups are one-off SQL.
- Update [docs/api/projects.md](../api/projects.md), [docs/api/connections.md](../api/connections.md),
  the feature docs and the Manual's repos topic where they describe the old flow.
