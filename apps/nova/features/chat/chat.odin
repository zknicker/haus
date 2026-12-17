package chat
import "kit:ui"

Composer :: enum i32 { Empty, Ready, Sending, Failed }

View :: struct {
    messages, read_failed: i32,
    composer: Composer,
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

    box := ui.box(left,bottom-84,width,56)
    ui.fill(c,box,.Surface,18)
    ui.stroke(c,box,s.composer == .Failed ? .Danger : .Line,18)
    ui.target(c,{left+17,bottom-67,width-78,23},"Message",Action.Editor)
    submit := ui.box(left+width-45,bottom-73,34,34)
    enabled := s.composer == .Ready || s.composer == .Failed
    ui.fill(c,submit,enabled ? .Accent : .Raised,17)
    ui.symbol(c,submit,s.composer == .Sending ? "ellipsis" : "arrow.up",enabled ? .On_Accent : .Muted,15)
    if enabled { ui.target(c,submit,"Send",Action.Send) }
    if s.composer == .Failed {
        ui.label(c,{left+5,bottom-27,width-10,24},"Couldn’t confirm delivery. Send again to retry.",.Caption,.Danger)
    }
}
