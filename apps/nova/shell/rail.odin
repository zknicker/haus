package shell
import "kit:ui"
import "feature:sections"
import "feature:sidebar"

CARD_X :: ui.CARD_GUTTER + ui.RAIL_WIDTH
lead_width :: proc(s:^Workspace) -> f32 {
    return CARD_X+1+clamp(s.sidebar_width,208,360)
}

draw_rail :: proc(c:^ui.Canvas, s:^Workspace, rows:[^]sidebar.Row, h:f32) {
    lead := lead_width(s)
    y :: (ui.BAND_HEIGHT-ui.TAB_HEIGHT)/2
    history := [?]cstring{"Back","Forward"}
    for name,i in history {
        enabled := i == 0 ? s.tabs.back != 0 : s.tabs.forward != 0
        b := ui.box(ui.LIGHTS_WIDTH+f32(i)*(ui.TAB_HEIGHT+2),y,ui.TAB_HEIGHT,ui.TAB_HEIGHT)
        ui.symbol(c,b,i == 0 ? "ArrowLeft01Icon" : "ArrowRight01Icon",enabled ? .Text : .Muted,16)
        ui.target(c,b,name,i == 0 ? Action.Back : Action.Forward,enabled=enabled)
    }
    toggle := ui.box(lead-ui.SPACE*2-ui.TAB_HEIGHT,y,ui.TAB_HEIGHT,ui.TAB_HEIGHT)
    ui.icon_button(c,toggle,s.hidden != 0 ? "Show sidebar" : "Hide sidebar","SidebarLeftIcon",Action.Toggle_Sidebar,ink=.Muted)
    ui.fill(c,{lead-1,10,1,16},.Card_Edge)

    x :: (CARD_X-ui.RAIL_ITEM)/2
    marks := [?]cstring{"InboxIcon","CheckListIcon","Folder01Icon","Activity03Icon"}
    routes := [?]sections.Route{.Inbox,.Work,.Drive,.Activity}
    for route,i in routes {
        mid := (ui.BAND_HEIGHT+h-ui.CARD_GUTTER)/2 + (f32(i)-1.5)*(ui.RAIL_ITEM+ui.RAIL_GAP)
        b := ui.box(x,mid-ui.RAIL_ITEM/2,ui.RAIL_ITEM,ui.RAIL_ITEM)
        active := s.rail == route
        if active { ui.fill(c,b,.Raised,ui.identity_radius(ui.RAIL_ITEM)) }
        ui.symbol(c,b,marks[i],active ? .Text : .Muted,20)
        ui.target(c,b,"Section",Action.Section,i32(route),selected=active,radius=ui.identity_radius(ui.RAIL_ITEM))
    }
    account := ui.box(x,h-10-ui.RAIL_ITEM,ui.RAIL_ITEM,ui.RAIL_ITEM)
    if s.account != 0 { ui.photo(c,ui.inset(account,8),"account",ui.identity_radius(24)) }
    else { ui.symbol(c,account,"person.crop.circle",.Muted,22) }
    ui.target(c,account,"Account",Action.Account,role=.Popup)

    if s.hidden != 0 { return }
    header := ui.box(CARD_X+1,ui.BAND_HEIGHT+1,lead-CARD_X-1,ui.SIDEBAR_HEADER)
    ui.sidebar_header(c,header,Action.Commands,Action.New_Menu)
    end := h-ui.CARD_GUTTER-1
    edge := lead-1
    ui.fill(c,{edge,header.y,1,end-header.y},.Divider)
    ui.push(c,{box={CARD_X+208,header.y,360-208,end-header.y},kind=.Split_Range})
    ui.target(c,{edge-5,header.y,11,end-header.y},"Resize sidebar",Action.Sidebar_Width,role=.Splitter,radius=3)
    top := header.y+header.h
    sidebar.draw(c,&s.sidebar,{header.x,top,header.w,end-top},rows,Action.Sidebar,Action.Row_Menu)
}
