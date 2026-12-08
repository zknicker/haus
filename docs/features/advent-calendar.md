---
summary: The Christmas advent calendar, "Your year in Haus". The chip, the 24-door dialog, today's reveal, opened-door memory, and the dev date override. The chip is not mounted since the Inbox became the Decisions page.
read_when:
  - changing the advent calendar chip, dialog, doors, day card, or recap
  - changing which ornament a year-in-Haus fact shows, or the advent art assets
  - changing the advent.calendar read or how the App asks for it
  - testing a seasonal feature outside its season (haus.debug-today)
---

# Advent calendar

"Your year in Haus" is a December advent calendar: one painted door a day from Dec 1 to Dec 24,
each revealing one fact about the member's year on this Server in the innkeeper's voice. Dec 24
opens the recap. It exists only under a Christmas color theme and only from Dec 1 to Jan 6 in the
member's local time.

> NOTE: `AdventChip` (`apps/website/src/features/advent/advent-chip.tsx`) lost its mount when the
> old Inbox header was removed in `803e06c44`, so nothing opens the calendar today.

## What a member sees

- **The chip** shows today's door, "Day N", and a dot while today's door is shut. From Christmas
  Day it reads "Your year".
- **The dialog** is a 6×4 grid of doors. Past doors are open with the day's ornament, today's door
  glows until pressed, and doors to come are frosted and padlocked. Opening the dialog never opens
  today's door; pressing it does. From Dec 25 every door is open.
- **The reveal.** Today's door swings open, its ornament pops out, and the day card takes the
  doors' place with the fact and **See all days**. Reduced motion shows the card at once.
- Each ornament says something about its fact, such as a drum for the loudest channel
  (`apps/website/src/features/advent/ornaments.ts`).

## Data

The doors render at once; the `advent.calendar` read (`packages/haus-api/src/advent.ts`,
[Advent API](../api/advent.md)) fills only their words, and a pending card stays blank. If the read
fails, today's door still opens and the card says so. No stats are ever invented. Which doors a
member opened is per device in local storage.

## Check it outside December

In development builds, setting local storage `haus.debug-today` to `YYYY-MM-DD` stands in for today
(`apps/website/src/features/advent/local-today.ts`); reload after setting it. The sleigh ride reads
the same helper. A Server running with development auth (`HAUS_DEV_STACK=1`) skips its door-date
gate, so any door's copy loads. Production ignores both.
