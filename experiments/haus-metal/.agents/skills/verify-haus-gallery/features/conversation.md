# Conversation

Open AI chat. Hover Blippy’s message for quick actions. Right-click it or press
Control-Return on the focused message for the full menu. The gallery keeps sent text for this example only. Select text to use the system
copy menu. Drop a file to attach its name. A click on Attach file uses a sample PDF.

| Examples | Try with `./gallery.sh drive` | Check |
| --- | --- | --- |
| AI chat | `'AI chat' 'The unread badges are in.=>Reply' 'Attach file' 'Message #product' '@type=Looks good' @enter` | The receipt names Blippy and Brief.pdf. |
| Prompt input | `'Prompt input' Message @type=First @newline @type=Second @enter` | The field grows, sends both lines and shrinks. |
| Home composer | `'Home composer' 'Project=>product' 'Model=>GPT-5.6 Sol' 'Start a Task' '@type=Review the sidebar' @enter` | The receipt names the selected Project. |
| Task chat | `'Task chat' 'Running bun test…' 'Read shortcut-groups.ts'` | The step opens below its row. Check the moving edge in the paired review. |
| Messages, Decisions | `Decisions 'Write a reply' '@type=Tuesday' 'Send answer'` | The answer replaces the choices. |
| Attachments | `Attachments 'Cove.png=>Preview' @escape 'Cove.png=>Remove'` | Escape returns focus and Remove hides the image. |
| Emoji & reactions | `'AI chat' 'The unread badges are in.=>Add reaction' @right @right @space` | Heart appears in the reaction strip. |
| Tools & sources, Code & changes, Markdown & links | `'Code & changes' 'Copy code'` | The code copy action shows a checkmark. |
| Pages & widgets | `'Pages & widgets' Review 'Check the draft'` | A checklist opens beside the message and updates. |
| Chat search | `'Chat search' 'Search #product' @type=badges` | The matching message remains. |

Use `control:Reply` to begin a reply or `variant:Reply` to inspect an existing one.
