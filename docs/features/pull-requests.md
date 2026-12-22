---
summary: The pull request page in the App. It shows what changed with its pictures, whether it can merge and why not, checks, comments and file diffs, and lets a person merge, open the preview, or send a problem to the Task that owns it. Also where GitHub links open.
read_when:
  - changing the pull request page, its status strip, checks, comments, files or merge
  - changing where a GitHub link or a pull request link opens
  - changing what Send to Task posts, or how the page refreshes
---

# Pull requests

A pull request link opens a page in Haus at `/s/:slug/pulls/<owner>/<repo>/<number>`
([ADR 0068](../adr/0068-a-task-is-a-workspace-you-can-see-run-and-ship.md)). Any member can read a
pull request in a repository the Server's GitHub App installation reaches. The Server reads it live
from GitHub, so nobody has to sign in to GitHub to see it.

## The page

- **Header**: repository and number, who opened it and when, the title, its state, the branch and
  the branch it goes into, lines added and removed, the file count, and the Tasks that hold it.
- **Status strip**: one line that says whether it can merge, and why not. It carries the actions:
  **Merge**, **Open preview** when the head commit has a live deployment, and **Send to Task** on
  conflicts. GitHub sometimes needs a moment to work out whether a branch can merge. The strip then
  says so, the page reads it again every 2 seconds, at most 5 times, and **Check again** stays for
  after that.
- **Description**: as GitHub renders it, with its pictures and recordings. A picture opens large.
- **Checks**: failing and running ones by name. Passed and skipped ones fold into one line.
- **Comments**: reviews, comments on lines, and plain comments, oldest first. Resolved ones fold into
  one line. A very long conversation shows its newest comments and says so.
- **Files**: every changed file, closed. Opening one shows its diff.

When GitHub does not send the checks, comments or files, that section says so and the rest of the
page stays.

**Open on GitHub** in the page's band opens it in the person's own browser.

## Merging

Merge asks once, with a choice of method when the repository allows more than one. It merges the
commit that was on the page when the dialog opened. If someone pushes after that, the dialog closes,
a toast says the branch changed, and the page shows the new commit. Merging it starts over from
**Merge**. GitHub's own rules decide what may merge. The merge appears on GitHub as the Haus
bot. Agents have no way to merge.

## Send to Task

When a Task holds the pull request, a failing check, conflicts and each comment have **Send to
Task**. It posts a short message in that Task as the person who pressed it, and the Task's agent
picks it up like any other message. The message links a comment instead of quoting it. With several
Tasks, it goes to the first one that is not archived.

## Where links open

Every GitHub pull request link opens the page: in chats, Task pull request rows, Issue pages,
descriptions and comments. It opens like any other place, so Command-click and middle-click open a
new tab. When Haus cannot reach the repository, the page says so and has one **Open on GitHub**
button, which uses the person's own browser. Nothing opens there until they press it. Every other
GitHub link opens in that browser, because Haus's built-in one is signed out of GitHub.

## Staying current

The page shows the last copy while it reads a new one. It reads again when GitHub's webhooks change
the reading of a pull request that a Task holds ([Realtime](../api/realtime.md)), after a merge, and
when the person comes back to it. Other changes to that Task leave the page alone. Signed picture
links last a few minutes, and each read brings new ones.
