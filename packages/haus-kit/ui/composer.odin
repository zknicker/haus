package ui

// Haus compact PromptInput. TextKit measures at the original one-line width;
// a wrap may still fit on one line after the toolbar moves underneath.
PROMPT_EDGE :: 0.5
PROMPT_PAD :: SPACE*3+PROMPT_EDGE
PROMPT_LINE :: 21
PROMPT_REPLY :: PROMPT_ACTION+SPACE*2+PROMPT_EDGE
PROMPT_FILES :: SPACE*21
PROMPT_FILE_SIDE :: SPACE*16

message_height :: proc(text_height:f32, attachment_height:f32 = 0) -> f32 {
    if text_height == 0 && attachment_height == 0 { return PROMPT_ROW }
    return PROMPT_ROW+max(f32(SPACE*18),text_height+SPACE*3)+attachment_height
}

message_prompt :: proc(c:^Canvas, b:Box, placeholder:cstring, edit,send,attach:$A, input:i32,
                       state:Prompt_State, value:i32 = 0, attachment_height:f32 = 0, replying:bool = false) {
    expanded := b.h > PROMPT_ROW
    line := PROMPT_LINE*max(f32(1),c.text_scale)
    curve:Curve = expanded ? .Squircle : .Round
    radius:f32 = expanded || replying ? RADIUS*5 : SPACE*6
    inset:f32 = expanded ? PROMPT_PAD : PROMPT_INSET+PROMPT_EDGE
    action_y := b.y+b.h-inset-PROMPT_ACTION
    left := box(b.x+inset,action_y,PROMPT_ACTION,PROMPT_ACTION)
    right := box(b.x+b.w-inset-PROMPT_ACTION,action_y,PROMPT_ACTION,PROMPT_ACTION)
    pad:f32 = expanded ? PROMPT_PAD : PROMPT_EDGE+SPACE*12
    top := expanded ? b.y+PROMPT_PAD+attachment_height : b.y+(b.h-line)/2
    if attachment_height > 0 { top -= SPACE*2 }
    height := expanded ? max(line,action_y-top-SPACE) : line

    // The Mac host moves this group on one clock. Its buttons keep their real hit boxes.
    start := c.count
    push(c,{box=b,kind=.Composer,ink=state == .Failed ? .Danger : .Field_Border,radius=radius,curve=curve,selected=i32(replying)})
    control_frame(c,b,edit,radius,curve)
    target(c,{b.x+pad,top,b.w-pad*2,height},placeholder,edit,input,.Editor,radius=5)
    paperclip := begin_appearance(c,left,.Secondary,PROMPT_ACTION/2,false,curve=.Round)
    fill(c,left,.Raised,PROMPT_ACTION/2,.Round)
    push(c,{box=left,kind=.Attachment_Mark,ink=.Text,radius=15})
    end_appearance(c,paperclip)
    target(c,left,"Attach file",attach,1,radius=PROMPT_ACTION/2,curve=.Round)
    prompt_send(c,right,send,state,value)
    if start < len(c.output) { c.output[start].value = i32(c.count-start) }
}

prompt_send :: proc(c:^Canvas, b:Box, send:$A, state:Prompt_State, value:i32 = 0, send_name:cstring = "Send") {
    ready := state != .Empty && state != .Sending
    bg:Ink = state == .Stop ? .Text : .Accent
    icon:cstring = state == .Stop ? "stop.fill" : state == .Sending ? "ellipsis" : "arrow.up"
    action:cstring = state == .Stop ? "Stop" : state == .Failed ? "Retry send" : send_name
    submit := begin_appearance(c,b,.Primary,b.h/2,!ready,interactive=ready && state != .Stop,curve=.Round)
    fill(c,b,bg,b.h/2,.Round)
    symbol(c,b,icon,state == .Stop ? .Base : .On_Accent,b.h > PROMPT_ACTION ? 15 : 13)
    end_appearance(c,submit)
    target(c,b,action,send,value,enabled=ready,radius=b.h/2,curve=.Round)
}

message_reply :: proc(c:^Canvas, b:Box, cancel:$A) {
    close := box(b.x+b.w-PROMPT_INSET-PROMPT_EDGE-PROMPT_ACTION,b.y+SPACE+PROMPT_EDGE,PROMPT_ACTION,PROMPT_ACTION)
    start := c.count
    push(c,{box=b,kind=.Composer_Reply,radius=RADIUS*5,text="Replying to"})
    icon_button(c,close,"Cancel reply","xmark",cancel)
    if start < len(c.output) { c.output[start].value = i32(c.count-start) }
}
