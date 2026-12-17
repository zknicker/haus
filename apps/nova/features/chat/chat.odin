package chat
import "kit:ui"

View :: struct {
    messages, read_failed: i32,
    composer: ui.Prompt_State,
    task: i32,
}

draw :: proc(c:^ui.Canvas, bounds:ui.Box, s:View, $Action:typeid) {
    x, w, bottom := bounds.x, bounds.w, bounds.y+bounds.h
    width := min(f32(792), w-56)
    left := x+(w-width)/2
    content := ui.box(left,bounds.y,width,bounds.h-109)
    if s.task != 0 {
        ui.value(c,{left,bounds.y+8,width,32},"task",0,.Subtitle)
        content.y += 42
        content.h -= 42
    }
    ui.target(c,content,"Messages",Action.Transcript)
    if s.read_failed == 0 && s.messages <= 0 {
        ui.label(c,content,s.messages == 0 ? "No messages yet" : "Loading messages…",.Body,.Muted,.Center)
    }
    if s.read_failed != 0 {
        ui.label(c,{left,bottom-109,width,24},"Couldn’t sync chat. Reload to try again.",.Caption,.Danger)
    }

    box := ui.box(left,bottom-28-ui.PROMPT_ROW,width,ui.PROMPT_ROW)
    ui.prompt(c,box,"Message",Action.Editor,Action.Send,0,s.composer)
    if s.composer == .Failed {
        ui.label(c,{left+5,bottom-27,width-10,24},"Couldn’t confirm delivery. Send again to retry.",.Caption,.Danger)
    }
}
