package shell
import "kit:ui"
import "feature:sections"
import "feature:sidebar"

draw_rail :: proc(c:^ui.Canvas, s:^Workspace, rows:[^]sidebar.Row, w,h:f32, working:bool) -> f32 {
    x :: 54
    ui.fill(c,{0,0,x,h},.Rail)
    ui.effect(c,{2,5,50,50},.Orb,0,working ? 0 : 3,0.8)
    if s.tabs.count == 0 { return x }

    ui.target(c,{8,11,38,38},"Home",Action.New_Task,key=1)
    toggle := ui.box(8,h-50,38,38)
    ui.symbol(c,toggle,"sidebar.left",.Muted,17)
    ui.target(c,toggle,s.hidden != 0 ? "Show sidebar" : "Hide sidebar",Action.Toggle_Sidebar)

    routes := [?]sections.Route{.Inbox,.Work,.Drive,.Activity}
    for route,i in routes {
        b := ui.box(8,h/2-85+44*f32(i),38,38)
        active := s.rail == route
        if active { ui.fill(c,b,.Raised,ui.BUTTON_RADIUS) }
        ui.symbol(c,b,sections.icons[route],active ? .Accent : .Muted,18)
        ui.target(c,b,"Section",Action.Section,i32(route))
    }
    if s.hidden != 0 {
        search := ui.box(8,62,38,38)
        ui.symbol(c,search,"magnifyingglass",.Muted,17)
        ui.target(c,search,"Command menu",Action.Commands)
        return x
    }

    width := clamp(w*0.19,f32(198),f32(246))
    ui.value(c,{x+16,13,width-26,24},"server",0,.Subtitle)
    states := [?]cstring{"Connecting…","Connected","Reconnecting…","Disconnected"}
    ui.label(c,{x+16,36,width-26,19},states[s.connection],.Caption,.Muted)
    header := ui.box(x,59,width,ui.SIDEBAR_HEADER)
    ui.sidebar_header(c,header,Action.Commands,Action.New_Menu)
    top := header.y+header.h
    sidebar.draw(c, &s.sidebar, {x,top,width,h-top}, rows, Action.Sidebar)
    return x+width
}
