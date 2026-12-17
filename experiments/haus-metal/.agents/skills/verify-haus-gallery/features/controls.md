# Controls, content and feedback

Choose a variant below the preview or in the inspector. Use Tab to enter a group and arrows
to change selection. Text size is in the top toolbar. Inspect the resulting PNGs, including
the focus ring after a key press.

| Examples | Try with `./gallery.sh drive` | Check |
| --- | --- | --- |
| Buttons, Icon buttons | `Buttons Continue Enabled` | Done becomes disabled. Appending Done must fail. |
| Text fields, Selection | `'Text fields' Validation 'Enter at least 3 characters' @type=abc Save` | The validation error clears and the field saves. |
| Search & commands | `'Search & commands' 'Search or run a command…' @type=wor @down @enter @escape` | Work opens. Escape clears search. |
| Select & menus, Tags & filters | `'Tags & filters' Filters Done 'Clear all'` | Only completed work remains, then all three rows return. |
| Sliders & steppers, Date & time, Color picker | `'Color picker' 'Choose color' @right @up @tab @right @escape Copy` | The picker stays at the swatch. Arrows change saturation, brightness and hue. Escape restores focus and Copy reads the hex. |
| Cards, Avatars & badges, Hover cards | `Cards 'Card menu=>Pin' Follow` | The pin appears and Follow changes to Following. |
| Data grid, Usage & charts | `'Data grid' 'Cove.png'` | Selected file changes in the inspector. |
| Alerts & toasts, Context menus | `'Context menus' 'More actions=>Pin' 'product=>Archive'` | Both menu owners act on the same row. |
| Dialogs & sheets | `'Dialogs & sheets' 'Rename Project' @type=Roadmap @tab @tab @enter` | Save replaces the dialog with the result. |
| Empty & loading, Activity marks, Progress | `Progress Completion=45 Waiting` | The progress bar is amber at 45%. |
