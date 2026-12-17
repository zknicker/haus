# Controls, content and feedback

Choose a variant below the preview or in the inspector. Use Tab to enter a group and arrows
to change selection. Text size is in the top toolbar. Inspect the resulting PNGs, including
the focus ring after a key press.

| Examples | Try with `./gallery.sh drive` | Check |
| --- | --- | --- |
| Buttons, Icon buttons | `Buttons Continue Enabled` | Done becomes disabled. Appending Done must fail. |
| Text fields, Selection | `'Text fields' Validation 'Captain name' @type=ab @type=c Save` | The validation error clears and the field saves. |
| Search & commands | `'Search & commands' 'Search or run a command…' @type=wor @down @enter @escape` | Work opens. Escape clears search. |
| Select & menus, Tags & filters | `'Tags & filters' Filters 'Project is Haus' @right @delete @backspace 'Remove tag, Project is Haus'` | Removing Status reveals more issues. Removing the last tag returns focus to Filter. |
| Sliders & steppers, Date & time, Color picker | `'Color picker' 'Choose color' @right @up @tab @right @escape Copy` | The picker stays at the swatch. Arrows change saturation, brightness and hue. Escape restores focus and Copy reads the hex. |
| Cards, Avatars & badges, Hover cards | `Cards 'Card menu=>Pin' Follow` | The pin appears and Follow changes to Following. |
| Data grid, Usage & charts | `'Data grid' 'Cove.png'` | Selected file changes in the inspector. |
| Alerts & toasts, Context menus | `'Context menus' 'More actions=>Pin' 'product=>Archive'` | Both menu owners act on the same row. |
| Dialogs & sheets | `'Dialogs & sheets' 'Rename Project' @type=Roadmap @tab @tab @enter` | Save replaces the dialog with the result. |
| Empty & loading, Activity marks, Progress | `Progress Completion=45 Waiting` | The 45% download changes to an indeterminate wait. |
