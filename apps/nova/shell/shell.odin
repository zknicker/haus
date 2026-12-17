package shell
import "base:runtime"
import "kit:ui"
import "feature:chat"
import "feature:home"
import "feature:sections"
import "feature:sidebar"
import "feature:browser"

Action :: enum i32 {
    Sidebar, Reload, Transcript, Editor, Send, Select_Tab, Close_Tab, Back, Forward,
    Select_Page, Close_Page, Reload_Page, Web_Content, Divider, New_Task, Prompt, Pick, Start,
    Section, Toggle_Sidebar, Commands,
}
Connection :: enum i32 { Starting, Live, Reconnecting, Stopped }
Workspace :: struct {
    sidebar: sidebar.View,
    connection: Connection,
    tabs: Tab_Row,
    chat: chat.View,
    pages, page, web_focused: i32,
    browser: browser.View,
    divider, minimum_width: f32,
    is_home: i32,
    home: home.View,
    hidden: i32,
    rail: sections.Route,
    section: sections.View,
}

@(export)
nova_scene :: proc "c" (s:^Workspace, rows:[^]sidebar.Row, w,h:f32, commands:[^]ui.Command, capacity:i32) -> i32 {
    context = runtime.default_context()
    c := ui.Canvas{output=commands[:capacity]}
    ui.fill(&c,{0,0,w,h},.Base)
    working := s.connection == .Starting || s.chat.composer == .Sending || s.home.sending != 0
    rail := draw_rail(&c,s,rows,w,h,working)

    s.minimum_width = 720
    if s.tabs.count > 0 {
        width := w-rail
        if s.pages > 0 {
            s.minimum_width = s.hidden != 0 ? 895 : 1106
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
        area := ui.box(rail,58,width,h-58)
        if s.section.route != .None {
            sections.draw(&c,area,&s.section)
        } else if s.is_home != 0 {
            home.draw(&c,area,s.home,Action)
        } else {
            chat.draw(&c,area,s.chat,Action)
        }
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
