package chat
import "kit:ui"

Action :: enum i32 { Channel, Reload, Transcript, Editor, Send }
Composer :: enum i32 { Empty, Ready, Sending, Failed }

View :: struct {
    messages, read_failed: i32,
    composer: Composer,
}

draw :: proc(c:^ui.Canvas, bounds:ui.Box, s:View) {
    x, w, h := bounds.x, bounds.w, bounds.h
    ui.symbol(c,{x+23,0,20,58},"number",.Muted,17)
    ui.value(c,{x+52,0,w-115,58},"title",0,.Subtitle)
    reload := ui.box(x+w-52,13,32,32)
    ui.symbol(c,reload,"arrow.clockwise",.Muted,14)
    ui.target(c,reload,"Reload",Action.Reload)
    ui.fill(c,{x,57,w,1},.Line)

    width := min(f32(792), w-56)
    left := x+(w-width)/2
    content := ui.box(left,58,width,h-167)
    ui.target(c,content,"Messages",Action.Transcript)
    if s.read_failed == 0 && s.messages <= 0 {
        ui.label(c,content,s.messages == 0 ? "No messages yet" : "Loading messages…",.Body,.Muted,.Center)
    }
    if s.read_failed != 0 {
        ui.label(c,{left,h-109,width,24},"Couldn’t load messages. Reload to try again.",.Caption,.Danger)
    }

    box := ui.box(left,h-84,width,56)
    ui.fill(c,box,.Surface,18)
    ui.stroke(c,box,s.composer == .Failed ? .Danger : .Line,18)
    ui.target(c,{left+17,h-67,width-78,23},"Message",Action.Editor)
    submit := ui.box(left+width-45,h-73,34,34)
    enabled := s.composer == .Ready || s.composer == .Failed
    ui.fill(c,submit,enabled ? .Accent : .Raised,17)
    ui.symbol(c,submit,s.composer == .Sending ? "ellipsis" : "arrow.up",enabled ? .On_Accent : .Muted,15)
    if enabled { ui.target(c,submit,"Send",Action.Send) }
    if s.composer == .Failed {
        ui.label(c,{left+5,h-27,width-10,24},"Couldn’t confirm delivery. Send again to retry.",.Caption,.Danger)
    }
}
