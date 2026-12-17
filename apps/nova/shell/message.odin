package shell
import "base:runtime"
import "kit:ui"
import "feature:chat"

@(export)
nova_message_actions :: proc "c" (mode:chat.Mode, viewport,anchor:ui.Box, selected:u64, link,writable:i32,
                                  commands:[^]ui.Command, capacity:i32) -> i32 {
    context = runtime.default_context()
    c := ui.Canvas{output=commands[:capacity]}
    chat.actions(&c,mode,viewport,anchor,selected,link!=0,writable!=0)
    return i32(c.count)
}

@(export)
nova_reaction :: proc "c" (index:i32) -> cstring {
    if index < 0 || index >= len(ui.reactions) { return nil }
    return ui.reactions[index].emoji
}
