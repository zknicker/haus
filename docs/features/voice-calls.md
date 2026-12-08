---
summary: The iPhone voice-call preview. A phone button in an Agent DM connects to OpenAI GPT-Live, which speaks as the Agent and hands requests to the Agent's own session as DM messages.
read_when:
  - changing Agent voice calls, live audio, or spoken request delivery
  - connecting a voice model to an existing Agent session
---

# Agent voice calls

The iPhone app shows a phone button in an Agent DM. The call speaks through OpenAI `gpt-live-1`,
while the Agent keeps its own model, tools, and global session. A call needs a running Agent and a
reachable runner (`voiceCallRefusal` in `apps/server/src/voice/voice-context.ts`).

## What the caller hears

- The voice speaks in first person as the Agent, using its description, standing brief, and
  conversation style. It greets briefly and acknowledges a request once.
- It knows the newest DM messages and what the Agent is doing now. When that is not enough to
  answer, it delegates to the Agent.
- A delegated request is saved as the caller's DM message, so the Agent gets it through its
  ordinary inbox. The Agent's replies become spoken commentary. Captions and filler are never
  saved.
- Interrupting the voice or hanging up never cancels work already handed to the Agent.
- Captions, mute, and hangup are on the call sheet.

## Limits of the preview

- Audio and the seeded context go to OpenAI, even when the Agent uses another vendor. The Server
  holds the key (`HAUS_OPENAI_API_KEY`); it needs GPT-Live access.
- One call per person per Server process, at most ten minutes.
- A session rotation, lost DM access, or a stopped Agent ends the call instead of changing its
  target.
- A call ends when the app backgrounds or audio is interrupted. Background calling, CallKit, and
  reconnection are out of scope.

## Wire

The authenticated WebSocket is `/voice/call?serverId=…&chatId=…`. Its event schemas live in
`packages/haus-api/src/voice.ts`. The Server speaks OpenAI's
[GPT-Live WebSocket protocol](https://developers.openai.com/api/docs/guides/voice-websockets?api=live)
with [client delegation](https://developers.openai.com/api/docs/guides/live-delegation).

## Check it on a device

The Simulator cannot prove audio quality or latency. On a physical iPhone, open an Agent DM, call,
ask about its current work, ask for a small task, and check that the request and reply appear in
the DM. Test mute, interruption, and hangup with the speaker and with headphones. Recheck device
audio after any change to the audio lifecycle. Local setup is in
[Simulator development](../operations/development.md#haus-for-iphone-in-simulator).
