package ui

field :: proc(c:^Canvas, b:Box, placeholder:cstring, action:$A, value:i32,
              role:Role = .Field, invalid:bool = false, disabled:bool = false, trailing:f32 = 0) {
    radius := role == .Editor ? f32(RADIUS*3) : b.h/2
    fill(c,b,disabled ? .Raised : .Surface,radius)
    stroke(c,b,invalid ? .Danger : .Outline,radius)
    x:f32 = 14
    if role == .Search {
        symbol(c,{b.x+12,b.y,18,b.h},"magnifyingglass",.Muted,14)
        x = 38
    }
    area := box(b.x+x,b.y+7,b.w-x-14-trailing,b.h-14)
    if disabled { label(c,area,placeholder,.Body,.Muted) }
    if !disabled { field_frame(c,b,action,radius) }
    target(c,area,placeholder,action,value,role,enabled=!disabled,radius=5)
}

picker :: proc(c:^Canvas, b:Box, title,selected:cstring, action:$A, value:i32, icon:cstring = nil, framed:bool = true) {
    if framed { stroke(c,b,.Outline,b.h/2) }
    x:f32 = framed ? 14 : 6
    if icon != nil {
        symbol(c,{b.x+x,b.y,16,b.h},icon,.Muted,13)
        x += 22
    }
    label(c,{b.x+x,b.y,b.w-x-25,b.h},selected,.Detail,framed ? .Text : .Muted)
    symbol(c,{b.x+b.w-24,b.y,15,b.h},"chevron.up.chevron.down",.Muted,10)
    target(c,b,title,action,value,.Popup,radius=b.h/2)
}

Prompt_State :: enum i32 { Empty, Ready, Sending, Failed, Stop }
PROMPT_ROW :: SPACE*12
PROMPT_ACTION :: SPACE*8
PROMPT_INSET :: SPACE*2

prompt :: proc(c:^Canvas, b:Box, name:cstring, edit,send:$A, input:i32, state:Prompt_State,
               leading:f32 = 0, large:bool = false, value:i32 = 0) {
    radius := min(b.h/2,f32(RADIUS*5))
    fill(c,b,.Surface,radius)
    stroke(c,b,state == .Failed ? .Danger : .Outline,radius)
    d:f32 = large ? SPACE*9 : PROMPT_ACTION
    edge:f32 = large ? SPACE*3 : PROMPT_INSET
    x := b.x+leading+14
    button_box := box(b.x+b.w-edge-d,b.y+b.h-edge-d,d,d)
    editor := box(x,b.y+11,button_box.x-x-10,b.h-22)
    field_frame(c,b,edit,radius)
    target(c,editor,name,edit,input,.Editor,radius=5)

    enabled := state != .Empty && state != .Sending
    bg:Ink = state == .Stop ? .Text : !enabled ? .Disabled_Accent : state == .Failed ? .Danger : .Accent
    fg:Ink = state == .Stop ? .Base : state == .Failed ? .On_Danger : .On_Accent
    action:cstring = state == .Stop ? "Stop" : state == .Failed ? "Retry send" : "Send"
    icon:cstring = state == .Stop ? "stop.fill" : state == .Sending ? "ellipsis" : "arrow.up"
    fill(c,button_box,bg,d/2)
    symbol(c,button_box,icon,fg,15)
    target(c,button_box,action,send,value,enabled=enabled,radius=d/2)
}
