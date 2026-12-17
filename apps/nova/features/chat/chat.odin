package chat
import "kit:ui"

View :: struct {
    messages, read_failed: i32,
    composer: ui.Prompt_State,
    task, read_only, replying, attachments, history, recovery, notice: i32,
    editor_height: f32,
}

draw :: proc(c:^ui.Canvas, bounds:ui.Box, s:View, $Action:typeid) {
    w := min(f32(1176), bounds.w-24)
    x := bounds.x+(bounds.w-w)/2
    y := bounds.y
    bottom := y+bounds.h-12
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
        h := max(f32(ui.PROMPT_ROW),min(s.editor_height+22,140))
        bottom -= h
        ui.message_prompt(c,{x,bottom,w,h},"Message",Action.Editor,Action.Send,Action.Attach,0,s.composer,s.task==0)
        if s.attachments != 0 {
            bottom -= 56
            ui.target(c,{x+6,bottom,w-12,52},"Attachments",Action.Files)
        }
        if s.replying != 0 {
            bottom -= 36
            ui.symbol(c,{x+13,bottom,18,34},"arrowshape.turn.up.left",.Muted,13)
            ui.value(c,{x+38,bottom,w-80,34},"reply",0,.Detail)
            ui.icon_button(c,{x+w-37,bottom,32,32},"Cancel reply","xmark",Action.Cancel_Reply)
        }
        if s.recovery != 0 {
            bottom -= 40
            ui.value(c,{x+8,bottom,w-145,34},"failed",0,.Detail,.Danger_Text)
            ui.button(c,Action.Retry,{x+w-133,bottom,61,32},"Retry",.Secondary)
            ui.button(c,Action.Discard,{x+w-70,bottom,70,32},"Discard",.Ghost)
        }
    }
    if s.history != 0 {
        bottom -= 38
        ui.button(c,Action.Latest,{x+w/2-58,bottom,116,32},"Go to latest",.Secondary)
    }
    content := ui.box(x,y,w,bottom-y-4)
    ui.target(c,content,"Messages",Action.Transcript)
    if s.read_failed == 0 && s.messages <= 0 {
        ui.label(c,content,s.messages == 0 ? "No messages yet" : "Loading messages…",.Body,.Muted,.Center)
    }
}
