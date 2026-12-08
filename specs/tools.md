---
summary: Tools and tool access. What an Agent's tools are, how settings (never prompts) grant them, what the Server keeps of a tool call, and where each tool family's contract lives.
read_when:
  - adding an Agent tool or changing how a tool is granted
  - deciding whether a tool result may appear in a chat
---

# Tools

A tool is an action an Agent takes. A skill teaches; owning one grants no tool
([skills](skills.md)).

## Where tools come from

- Haus tools run on the runner: the harness tool set, `execute` over granted Server MCP tools, and
  the top-level `browser` and `desktop` tools ([Runtime drivers](runtime-drivers.md#the-agents-tools)).
- Web search and fetch run on the runner through the model's own connection
  ([Web reach](runtime-drivers.md#web-reach)).
- Native harness tools that would bypass Haus or wait on a host answer stay off. Agents ask people
  in a Haus message and schedule with reminders.

## Access

- Haus has no interactive tool approval prompts. Settings grant; conversations only ask questions.
- MCP tools follow a Project's connection grant, rechecked by the Server immediately before every
  upstream call. Discovery adds no permission layer, and new upstream tools follow the grant
  ([MCP](mcp.md#agent-access)). Credentials stay at the Server and never enter prompts or tool
  arguments.
- `desktop` needs the per-Device Computer use switch, which is consent, not a sandbox: a Captain's
  `bash` on its Machine already has the machine user's full power
  ([Computer use](computer-use.md#what-the-setting-guards)).

## Results

- Durable product effects go through typed Server APIs (messages, Tasks, reminders, skills, MCP
  calls). A raw tool result never becomes a chat row.
- The Server may keep a bounded list of tool names in a turn summary, never arguments, command
  contents, reasoning, or arbitrary results ([Agent activity](agent-activity.md)).
