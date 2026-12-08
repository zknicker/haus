---
summary: A citation in Haus is a Markdown link in the message body, on every runtime. Web search stays native where the provider runs it inside the Agent's request, Gemini keeps its grounded side-call, and the Server strips provider reference markers (U+E200 to U+E201 spans) from Agent-authored bodies at send.
read_when:
  - changing how an Agent cites web sources, or the prompt's citation sentence
  - changing web search routes on Pi or a connection's web search switch
  - changing what the Server does to an Agent's message body at send
  - seeing raw `cite` / `turn0search` markers or private-use characters in an Agent message
status: accepted
---

# ADR 0061: Citations Are Markdown Links

## Context

A GPT Agent on the ChatGPT backend posted a sentence ending in a `citeturn751610search4` marker
written in private-use characters. An Agent posts by writing its body into `haus message send`
([ADR 0014](0014-cli-is-the-agents-only-output-channel.md)), so the body is a tool argument. Every
provider's native citation format attaches to final assistant text and never reaches Haus. The
ChatGPT backend's inline marker ids map to no URL through any API.

## Decision

1. **A citation is a Markdown link in the message body,** on every runtime. It survives the CLI
   output channel and renders with existing link rendering.
2. **Web search stays where it runs.** OpenAI through ChatGPT, xAI, and OpenRouter search natively
   inside the Agent's request, which keeps the conversation in context and costs no extra call.
   Gemini keeps the grounded side-call behind the runner's `web_search` tool, because Gemini 3
   tool combination is Preview-only. Claude's WebSearch is unchanged.
3. **The prompt tells every Agent** to cite a web source as a Markdown link to the page it read.
4. **The Server strips provider reference markers at send:** every U+E200 to U+E201 span and any
   stray U+E200, U+E201, or U+E202, then the whitespace each removal left
   (`apps/server/src/chats/provider-reference-markers.ts`). Markers are never stored. A body of
   only markers fails as an empty body.

## Consequences

- Links depend on the model following the prompt. The `citations` eval
  (`scripts/agent-tests/scenarios/web-search-cites-links.mjs`) measures it per runtime.
- A ChatGPT answer that ignores the prompt shows no source rather than garbage.
- Rejected: a grounded side-call for every provider (loses context and browsing), rewriting
  markers into links from a source log (ids do not verifiably map, and a wrong link is worse than
  none), and rendering markers as chips (no URL).
