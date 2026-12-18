package chat
import "kit:ui"

View :: struct {
    messages, read_failed: i32,
    composer: ui.Prompt_State,
    task, read_only, replying, attachments, recovery, notice: i32,
    recovery_failed, restore_disabled: i32,
    editor_height, recovery_width: f32,
}

draw :: proc(c:^ui.Canvas, bounds:ui.Box, s:View, $Action:typeid) {
    w := bounds.w-ui.SPACE*6
    x := bounds.x+(bounds.w-w)/2
    y := bounds.y
    bottom := y+bounds.h-ui.SPACE*2
    if s.task != 0 {
        ui.value(c,{x,y+8,w,32},"task",0,.Subtitle)
        y += 42
    }
    if s.notice != 0 || s.read_failed != 0 {
        bottom -= 24
        line := ui.box(x+8,bottom,w-16,24)
        if s.notice != 0 { ui.value(c,line,"chat-notice",0,.Caption,.Danger_Text) }
        else { ui.label(c,line,"Couldn’t sync chat. Reload to try again.",.Caption,.Danger_Text) }
    }
    if s.read_only != 0 {
        bottom -= ui.PROMPT_ROW
        ui.label(c,{x,bottom,w,ui.PROMPT_ROW},"This chat is read-only.",.Detail,.Muted,.Center)
    } else {
        files:f32 = s.attachments != 0 ? ui.PROMPT_FILES : 0
        // Reserve at least half of the chat for the conversation and any recovery bar.
        budget := (bottom-y)/2-files-ui.PROMPT_ROW-ui.SPACE*3
        limit := max(f32(ui.PROMPT_LINE*3),budget)
        h := ui.message_height(min(s.editor_height,limit),files)
        bottom -= h
        ui.message_prompt(c,{x,bottom,w,h},"Message",Action.Editor,Action.Send,Action.Attach,0,s.composer,
                          attachment_height=files,replying=s.replying != 0)
        if files>0 {
            ui.target(c,{x+ui.PROMPT_PAD,bottom+ui.PROMPT_PAD,w-ui.PROMPT_PAD*2,ui.PROMPT_FILE_SIDE},"Attachments",Action.Files)
        }
        if s.replying != 0 {
            bottom -= ui.PROMPT_REPLY
            ui.message_reply(c,{x,bottom,w,ui.PROMPT_REPLY},Action.Cancel_Reply)
        }
        if s.recovery != 0 {
            bottom -= recovery(c,{x,y,w,bottom-y},s,Action)
        }
    }
    content := ui.box(x,y,w,max(f32(0),bottom-y-4))
    ui.target(c,content,"Messages",Action.Transcript)
    if s.read_failed == 0 && s.messages <= 0 {
        ui.label(c,content,s.messages == 0 ? "No messages yet" : "Loading messages…",.Body,.Muted,.Center)
    }
}

// A compact Haus Alert. Leave room for a transcript row even in the smallest pane.
recovery :: proc(c:^ui.Canvas, area:ui.Box, s:View, $Action:typeid) -> f32 {
    gap :: ui.SPACE*2
    pad :: ui.SPACE*3
    title :: 19.5
    button :: ui.SPACE*17.5
    stride :: ui.BUTTON_SM+ui.SPACE
    first :: gap*2+title+ui.BUTTON_SM
    count := min(s.recovery, 1+max(0,i32((area.h-first-gap-ui.PROMPT_ROW)/stride)))
    h := first+f32(count-1)*stride
    y := area.y+area.h-h-gap
    failed := s.recovery_failed != 0
    ui.fill(c,{area.x,y,area.w,h},failed ? .Danger_Wash : .Raised,ui.RADIUS*3)
    ui.symbol(c,{area.x+pad,y,ui.SPACE*4,h},failed ? "exclamationmark.circle" : "doc.text",
              failed ? .Danger_Text : .Muted,13)
    x := area.x+pad+ui.SPACE*4+gap
    width := area.x+area.w-x-pad
    ui.value(c,{x,y+gap,width,title},"recovery",0,.Label)
    text := min(s.recovery_width,width-2*(gap+button))
    for i in 0..<count {
        top := y+gap+title+f32(i)*stride
        ui.value(c,{x,top,text,ui.BUTTON_SM},"draft",i,.Detail)
        left := x+text+gap
        ui.button(c,Action.Restore,{left,top,button,ui.BUTTON_SM},"Restore",.Outline,
                  disabled=s.restore_disabled != 0,value=i)
        ui.button(c,Action.Discard,{left+button+gap,top,button,ui.BUTTON_SM},"Dismiss",.Danger_Soft,value=i)
    }
    return h+gap
}
