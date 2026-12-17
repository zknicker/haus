package shell
import "base:runtime"
import "kit:ui"
import "feature:chat"
import "feature:browser"

Action :: enum i32 {
    Channel, Reload, Transcript, Editor, Send, Select_Tab, Close_Tab, Back, Forward,
    Select_Page, Close_Page, Reload_Page, Web_Content, Divider,
}
Connection :: enum i32 { Starting, Live, Reconnecting, Stopped }
Workspace :: struct {
    selected, channels, first: i32,
    connection: Connection,
    tabs: Tab_Row,
    chat: chat.View,
    pages, page, web_focused: i32,
    browser: browser.View,
    divider, minimum_width: f32,
}

@(export)
nova_scene :: proc "c" (s:^Workspace, unread:[^]i32, w,h:f32, commands:[^]ui.Command, capacity:i32) -> i32 {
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
        badge: f32
        if unread[i] > 0 {
            badge = unread[i] < 10 ? 20 : unread[i] < 100 ? 26 : 34
            ui.fill(&c,{rail-21-badge,y+7,badge,20},.Accent,10)
            ui.value(&c,{rail-15-badge,y,badge,34},"unread",i,.Caption,.On_Accent)
        }
        ui.value(&c,{50,y,rail-76-badge,34},"channel",i,.Label,active ? .Accent : .Text)
        ui.target(&c,b,"Channel",Action.Channel,i)
    }

    s.minimum_width = 720
    if s.selected >= 0 {
        width := w-rail
        if s.pages > 0 {
            // Both panes keep 420 pt and the sidebar takes a fifth of the window.
            s.minimum_width = 1052
            minimum := min(f32(420),(w-rail-1)/2)
            x := s.divider > 0 ? s.divider : (w+rail)/2
            x = clamp(x,rail+minimum,w-minimum-1)
            width = x-rail
            ui.fill(&c,{x,0,1,h},.Line)
            ui.target(&c,{x-4,0,9,h},"Resize panes",Action.Divider)
            draw_tabs(&c,{x+1,0,w-x-1,58},{s.pages,s.page,0,0},true,s.web_focused != 0)
            browser.draw(&c,{x+1,58,w-x-1,h-58},s.browser,Action)
        }
        draw_tabs(&c,{rail,0,width,58},s.tabs,false,s.web_focused == 0)
        chat.draw(&c,{rail,58,width,h-58},s.chat,Action)
    } else {
        b := ui.box(rail,0,w-rail,h)
        if s.connection == .Stopped {
            ui.label(&c,ui.center(b,b.w,32,-48),"Haus Server is offline",.Heading,.Text,.Center)
            ui.label(&c,ui.center(b,b.w,28,-14),"Start the local Haus stack and try again.",.Body,.Muted,.Center)
            ui.button(&c,Action.Reload,ui.center(b,96,36,38),"Retry")
        } else {
            ui.label(&c,b,"Opening Haus…",.Body,.Muted,.Center)
        }
    }
    return i32(c.count)
}
