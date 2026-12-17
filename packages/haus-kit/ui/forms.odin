package ui

field :: proc(c:^Canvas, b:Box, placeholder:cstring, action:$A, value:i32,
              role:Role = .Field, invalid:bool = false, disabled:bool = false, trailing:f32 = 0, filled:bool = false) {
    radius := role == .Editor ? f32(RADIUS*3) : b.h/2
    if filled { radius = BUTTON_RADIUS }
    fill(c,b,disabled || filled ? .Raised : .Surface,radius)
    if !filled || invalid { stroke(c,b,invalid ? .Danger : .Outline,radius) }
    x:f32 = 14
    if role == .Search {
        symbol(c,{b.x+12,b.y,18,b.h},"magnifyingglass",.Muted,14)
        x = 38
    }
    area := box(b.x+x,b.y+7,b.w-x-14-trailing,b.h-14)
    if disabled { label(c,area,placeholder,.Body,.Muted) }
    if !disabled { control_frame(c,b,action,radius) }
    target(c,area,placeholder,action,value,role,enabled=!disabled,radius=5)
}

picker :: proc(c:^Canvas, b:Box, title,selected:cstring, action:$A, index:i32, icon:cstring = nil) {
    stroke(c,b,.Outline,b.h/2)
    x:f32 = 14
    if icon != nil {
        symbol(c,{b.x+x,b.y,16,b.h},icon,.Muted,13)
        x += 22
    }
    label(c,{b.x+x,b.y,b.w-x-25,b.h},selected,.Detail)
    symbol(c,{b.x+b.w-24,b.y,15,b.h},"chevron.up.chevron.down",.Muted,10)
    target(c,b,title,action,index,.Popup,radius=b.h/2)
}

INLINE_HEIGHT :: 24
INLINE_GAP :: SPACE*2
INLINE_EDGE :: SPACE
INLINE_SPACE :: SPACE*1.5
INLINE_MARK :: 15
INLINE_CARET :: 12

inline_width :: proc(label_width:f32) -> f32 {
    return (INLINE_EDGE+INLINE_SPACE)*2 + INLINE_MARK + label_width + INLINE_CARET
}

// The symbol, label and indicator share one vertical axis and the same optical inset.
inline_picker :: proc(c:^Canvas, b:Box, title,icon:cstring, action:$A, index:i32,
                      selected:cstring = nil, enabled:bool = true, model:bool = false) {
    mark := box(b.x+INLINE_EDGE,b.y,INLINE_MARK,b.h)
    caret := box(b.x+b.w-INLINE_EDGE-INLINE_CARET,b.y,INLINE_CARET,b.h)
    name := box(mark.x+mark.w+INLINE_SPACE,b.y,b.w-inline_width(0),b.h)
    symbol(c,mark,icon,.Muted,13)
    if selected == nil { value(c,name,"choice",index,.Detail,.Muted) }
    else { label(c,name,selected,.Detail,.Muted) }
    symbol(c,caret,model ? "chevron.down" : "chevron.up.chevron.down",.Muted,9)
    target(c,b,title,action,index,.Popup,enabled=enabled,radius=RADIUS*0.75)
}

Prompt_State :: enum i32 { Empty, Ready, Sending, Failed, Stop }
PROMPT_ROW :: SPACE*12
PROMPT_ACTION :: SPACE*8
PROMPT_INSET :: SPACE*2

prompt :: proc(c:^Canvas, b:Box, name:cstring, edit,send:$A, input:i32, state:Prompt_State,
               leading:f32 = 0, large:bool = false, value:i32 = 0, send_name:cstring = "Send") {
    radius := min(b.h/2,f32(RADIUS*5))
    fill(c,b,.Surface,radius)
    stroke(c,b,state == .Failed ? .Danger : .Outline,radius)
    d:f32 = large ? SPACE*9 : PROMPT_ACTION
    edge:f32 = large ? SPACE*3 : PROMPT_INSET
    x := b.x+leading+14
    button_box := box(b.x+b.w-edge-d,b.y+b.h-edge-d,d,d)
    editor := box(x,b.y+11,button_box.x-x-10,b.h-22)
    control_frame(c,b,edit,radius)
    target(c,editor,name,edit,input,.Editor,radius=5)

    enabled := state != .Empty && state != .Sending
    bg:Ink = state == .Stop ? .Text : !enabled ? .Disabled_Accent : state == .Failed ? .Danger : .Accent
    fg:Ink = state == .Stop ? .Base : !enabled ? .Disabled_On_Accent : state == .Failed ? .On_Danger : .On_Accent
    action:cstring = state == .Stop ? "Stop" : state == .Failed ? "Retry send" : send_name
    icon:cstring = state == .Stop ? "stop.fill" : state == .Sending ? "ellipsis" : "arrow.up"
    fill(c,button_box,bg,d/2)
    symbol(c,button_box,icon,fg,15)
    target(c,button_box,action,send,value,enabled=enabled,radius=d/2)
}

message_prompt :: proc(c:^Canvas, b:Box, placeholder:cstring, edit,send,attach:$A, input:i32,
                       state:Prompt_State, files:bool = true, value:i32 = 0) {
    prompt(c,b,placeholder,edit,send,input,state,
           leading=files ? PROMPT_INSET+PROMPT_ACTION-6 : 0,value=value)
    if files {
        frame := box(b.x+PROMPT_INSET,b.y+b.h-PROMPT_INSET-PROMPT_ACTION,PROMPT_ACTION,PROMPT_ACTION)
        fill(c,frame,.Raised,frame.h/2)
        icon_button(c,frame,"Attach file","paperclip",attach,1)
    }
}
