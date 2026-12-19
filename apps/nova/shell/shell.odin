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
    Select_Page, Close_Page, Reload_Page, Web_Content, Divider, New_Tab, Prompt, Pick, Start,
    Section, Toggle_Sidebar, Commands, Attach, Files, Cancel_Reply, Restore, Discard, New_Menu,
    Filter, Section_Entry, Account, New_Page, Sidebar_Width, Row_Menu,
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
    swapped, account, new_page: i32,
    sidebar_width: f32,
}

@(export)
nova_scene :: proc "c" (s:^Workspace, rows:[^]sidebar.Row, marks:[^]Tab_Mark, w,h:f32, commands:[^]ui.Command, capacity:i32) -> i32 {
    context = runtime.default_context()
    c := ui.Canvas{output=commands[:capacity]}
    ui.fill(&c,{0,0,w,h},.Band)
    card := ui.box(CARD_X,ui.BAND_HEIGHT,w-CARD_X-ui.CARD_GUTTER,h-ui.BAND_HEIGHT-ui.CARD_GUTTER)
    ui.desktop_card(&c,card)
    s.minimum_width = 720
    if s.tabs.count > 0 {
        draw_rail(&c,s,rows,h)
        band := lead_width(s)
        left:f32 = s.hidden != 0 ? CARD_X+1 : band
        right := w-ui.CARD_GUTTER-1
        main := ui.box(left,card.y+1,right-left,card.h-2)
        if s.pages > 0 {
            pane_min :: 420
            s.minimum_width = left+2*pane_min+1+ui.CARD_GUTTER+1
            x := ui.split(&c,main,s.divider,pane_min,Action.Divider)
            ui.fill(&c,{x,10,1,16},.Card_Edge)
            web := ui.box(x+1,main.y,right-x-1,main.h)
            main.w = x-left
            if s.swapped != 0 { web, main = main, web }
            draw_tabs(&c,web,band,{s.pages,s.page,0,0},true,s.web_focused != 0)
            browser.draw(&c,web,s.browser,Action)
        }
        draw_tabs(&c,main,band,s.tabs,false,s.web_focused == 0,marks)
        area := main
        if s.new_page != 0 {
            ui.target(&c,area,"New tab page",Action.New_Page)
        } else if s.section.route != .None {
            sections.draw(&c,area,&s.section,Action)
        } else if s.is_home != 0 {
            home.draw(&c,area,s.home,Action)
        } else {
            chat.draw(&c,area,s.chat,Action)
        }
    } else {
        b := card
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
