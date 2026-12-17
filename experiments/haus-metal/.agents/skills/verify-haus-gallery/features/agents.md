# Agents

## Sub-features

Presence, simulated voice, message attachments and shared activity indicators.

## How to get to it (user POV)

Select Presence, Voice, Messages or Agent status under Agents. Choose a variant below the preview.
The right inspector changes appearance and playback.

## Driving it with gallery.sh

- `./gallery.sh drive Presence Listening Ember Intensity=28 'Show grid'` produces an orange orb
  with a ring, 28% intensity and no grid.
- `./gallery.sh drive Voice Echo Tide` shows teal filaments. Signal produces a tighter wave.
- `./gallery.sh drive Messages Blocked 'Show attachment'` hides the locked attachment while
  keeping the access request.
- `./gallery.sh drive 'Agent status' Waiting 'Show labels'` makes Luna's dot amber and hides the labels.

## Gotchas

These fixtures never start an Agent or use the microphone. Reduce Motion can start playback paused.
