package ui

Message_Action :: enum i32 { React, Copy, Reply, Panel, Turn }
Message_Mode :: enum i32 { Hover, Context, Picker }

message_actions :: proc(c:^Canvas, mode:Message_Mode, bounds,anchor:Box, selected:u64, link,writable,details:bool) {
    if mode == .Hover {
        pill := box(clamp(anchor.x+anchor.w-150,bounds.x+4,bounds.x+bounds.w-154),
                       max(anchor.y-34,bounds.y+4),150,30)
        message_toolbar(c,pill,selected,Message_Action.React,Message_Action.Copy,Message_Action.Reply,0,native_copy=true)
        return
    }
    more := message_menu(c,bounds,anchor,selected,Message_Action.React,Message_Action.Copy,Message_Action.Reply,Message_Action.Panel,Message_Action.Turn,
                            0,details=details,can_reply=writable,link=link,can_react=writable)
    if mode == .Picker { reaction_picker(c,bounds,more,selected,Message_Action.React) }
}
