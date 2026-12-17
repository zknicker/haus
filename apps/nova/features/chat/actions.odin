package chat
import "kit:ui"

Action :: enum i32 { React, Copy, Reply, Panel }
Mode :: enum i32 { Hover, Context, Picker }

actions :: proc(c:^ui.Canvas, mode:Mode, bounds,anchor:ui.Box, selected:u64, link,writable:bool) {
    if mode == .Hover {
        pill := ui.box(clamp(anchor.x+anchor.w-150,bounds.x+4,bounds.x+bounds.w-154),
                       max(anchor.y-34,bounds.y+4),150,30)
        ui.message_toolbar(c,pill,selected,Action.React,Action.Copy,Action.Reply,0)
        return
    }
    more := ui.message_menu(c,bounds,anchor,selected,Action.React,Action.Copy,Action.Reply,Action.Panel,
                            0,can_reply=writable,link=link,can_react=writable)
    if mode == .Picker { ui.reaction_picker(c,bounds,more,selected,Action.React) }
}
