package shell
import "base:runtime"
import "kit:ui"
import "feature:chat"

Connection :: enum i32 { Starting, Live, Reconnecting, Stopped }
Workspace :: struct {
    selected, channels, first: i32,
    connection: Connection,
    chat: chat.View,
}

@(export)
nova_scene :: proc "c" (s:^Workspace, w,h:f32, commands:[^]ui.Command, capacity:i32) -> i32 {
    context = runtime.default_context()
    c := ui.Canvas{output=commands[:capacity]}
    rail := clamp(w*0.20,f32(204),f32(258))
    ui.fill(&c,{0,0,w,h},.Base)
    ui.fill(&c,{0,0,rail,h},.Rail)
    ui.fill(&c,{rail-1,0,1,h},.Line)
    working := s.connection == .Starting || s.chat.composer == .Sending
    ui.effect(&c,{7,8,54,54},.Orb,0,working ? 0 : 3,0.8)
    ui.value(&c,{64,13,rail-80,24},"server",0,.Subtitle)
    states := [?]cstring{"Connecting…","Connected","Reconnecting…","Disconnected"}
    ui.label(&c,{64,36,rail-80,19},states[s.connection],.Caption,.Muted)
    ui.label(&c,{22,85,rail-42,20},"Channels",.Caption,.Muted)

    visible := i32((h-130)/38)
    s.first = clamp(s.first,0,max(s.channels-visible,0))
    for i in s.first..<min(s.channels,s.first+visible) {
        y := 113+f32(i-s.first)*38
        b := ui.box(11,y,rail-23,34)
        active := s.selected == i
        if active { ui.fill(&c,b,.Soft,9) }
        ui.symbol(&c,{22,y,19,34},"number",active ? .Accent : .Muted,13)
        ui.value(&c,{50,y,rail-72,34},"channel",i,.Label,active ? .Accent : .Text)
        ui.target(&c,b,"Channel",chat.Action.Channel,i)
    }

    if s.selected >= 0 {
        chat.draw(&c,{rail,0,w-rail,h},s.chat)
    } else {
        b := ui.box(rail,0,w-rail,h)
        if s.connection == .Stopped {
            ui.label(&c,ui.center(b,b.w,32,-48),"Haus Server is offline",.Heading,.Text,.Center)
            ui.label(&c,ui.center(b,b.w,28,-14),"Start the local Haus stack and try again.",.Body,.Muted,.Center)
            ui.button(&c,chat.Action.Reload,ui.center(b,96,36,38),"Retry")
        } else {
            ui.label(&c,b,"Opening Haus…",.Body,.Muted,.Center)
        }
    }
    return i32(c.count)
}
