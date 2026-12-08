---
summary: What the ChatGPT and Claude iPhone apps do (observed on an iPhone Duo, folded) that Haus iOS should learn from.
read_when: Designing or reviewing Haus iOS chrome, long-press menus, chat transcripts, sidebars, or the composer.
---

# iOS reference: ChatGPT and Claude (observed 2026-12-07)

Observed through iPhone Mirroring on Zach's iPhone Duo, folded (outer screen), light appearance.

## Shared by both

- **Floating chrome, no bars.** No navigation bar or bottom tab bar. Content runs full-bleed; chrome is
  44pt glass circles and capsules floating on the trailing edge (menu, compose, call/voice) and a
  vertical glass tab rail at the bottom-trailing corner on the Duo's narrow outer screen.
- **Sidebar = a few big destinations, then a plain list.** ChatGPT: Home, Rocky (its agent), More at
  ~20pt with outline icons, then a muted "Chats" label and plain one-line titles, no icons, no
  dates. Claude: "Recents" with View all, small chat glyphs, then "More". No cards, no separators.
- **Run summaries fold to one muted line**: "Worked for 18s ›" (ChatGPT), same as Haus.

## ChatGPT specifics

- **Agent chat is iMessage.** User bubbles accent-blue on the trailing side with a "Seen" receipt;
  agent bubbles neutral grey, generous radius, consecutive bubbles stacked tight. The agent's identity
  is a small floating avatar + name pill at the top of the transcript, not a header bar.
- **Message long-press** lifts the bubble in its own bubble shape, a reaction bar (♥ 👍 👎 😂 ‼️ ✓ +)
  floats above it, and a short menu (Reply, Copy, Select text) below. Everything else dims.
- **Row long-press previews the destination.** Long-pressing a chat in the sidebar lifts a preview of
  that chat's transcript (not the row), with a menu headed by a muted timestamp: Pin, Rename, Add to
  project ›, Lock chat, Archive, Delete (red, last).
- **Composer** is a single floating capsule: "+" leading, placeholder "Message Rocky", mic trailing.
- **Home** is a quiet greeting ("Afternoon / What's on your list?") plus one suggestion card.
- **Settings** are inset grouped cards with large continuous corners.

## Claude specifics

- **Composer is a two-row card**, not a capsule: text on top, controls below (+, model pill
  "Opus 5.5 Medium", mic, black voice circle).
- **Transcript is prose**, no assistant bubble; a compact row of action glyphs (copy, share, play,
  thumbs, retry) under each reply.
- **Empty state** is one serif greeting line under the mark.

## What this means for Haus iOS

1. Captain/Task/Project row long-press should preview the destination (the DM, the Task chat), the
   way ChatGPT does, instead of lifting the row. That also removes the platter-shape problem.
2. Message long-press should follow the iMessage pattern: lifted bubble, reaction bar above, short
   menu below.
3. Keep the per-Captain bubble colour; consider a floating Captain avatar + name pill over the
   transcript in place of a header bar.
4. Chrome can float (glass circles, capsule composer) rather than sit in bars.
