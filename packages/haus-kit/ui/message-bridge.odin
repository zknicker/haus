package ui
import "base:runtime"

@(export)
kit_message_actions :: proc "c" (mode:Message_Mode, viewport,anchor:Box, selected:u64, link,writable,details:i32,
                                  commands:[^]Command, capacity:i32) -> i32 {
    context = runtime.default_context()
    c := Canvas{output=commands[:capacity]}
    message_actions(&c,mode,viewport,anchor,selected,link!=0,writable!=0,details!=0)
    return i32(c.count)
}

@(export)
kit_reaction :: proc "c" (index:i32) -> cstring {
    if index < 0 || index >= len(reactions) { return nil }
    return reactions[index].emoji
}
