package shell
import "kit:ui"

Tab_Mark :: enum i32 { Home, Section, Task, Channel, Captain, Avatar }
Tab_Row :: struct { count, active, back, forward: i32 }

draw_tabs :: proc(c:^ui.Canvas, row:ui.Box, tabs:Tab_Row, web, focused:bool, marks:[^]Tab_Mark = nil) {
    x, y := row.x, row.y+12
    ui.fill(c,{x,row.y+row.h-1,row.w,1},.Line)
    if !web {
        back, forward := ui.box(x+12,y,32,34), ui.box(x+44,y,32,34)
        ui.symbol(c,back,"chevron.left",tabs.back > 0 ? .Text : .Line,14)
        ui.symbol(c,forward,"chevron.right",tabs.forward > 0 ? .Text : .Line,14)
        if tabs.back > 0 { ui.target(c,back,"Back",Action.Back) }
        if tabs.forward > 0 { ui.target(c,forward,"Forward",Action.Forward) }
    }
    start: f32 = web ? 12 : 84
    area := row.w-start-(web ? 12 : 88)
    visible := clamp(i32(area/38),1,tabs.count)
    first := clamp(tabs.active-visible/2,0,tabs.count-visible)
    width := min(f32(ui.TAB_WIDTH+ui.TAB_GAP),area/f32(visible))
    for i in first..<first+visible {
        tab := ui.box(x+start+f32(i-first)*width,y+3,width-ui.TAB_GAP,ui.TAB_HEIGHT)
        active := i == tabs.active
        closable := (web || tabs.count > 1) && (tab.w >= 110 || active && tab.w >= 66)
        icon:cstring = "globe"
        portrait:cstring
        if !web {
            switch marks[i] {
            case .Home: icon = "house"
            case .Section: icon = "square.grid.2x2"
            case .Task: icon = "checklist"
            case .Channel: icon = "number"
            case .Captain: icon = "person.crop.square"
            case .Avatar: portrait = "captain"
            }
        }
        ui.tab(c,tab,"Tab",icon,web ? Action.Select_Page : Action.Select_Tab,
            web ? Action.Close_Page : Action.Close_Tab,i,active,closable,focused,web ? "page" : "tab",portrait=portrait)
    }
    if web { return }
    home := ui.box(x+start+width*f32(visible),y,32,34)
    ui.symbol(c,home,"square.and.pencil",.Muted,14)
    ui.target(c,home,"New Task",Action.New_Task)
    reload := ui.box(x+row.w-48,y,32,34)
    ui.symbol(c,reload,"arrow.clockwise",.Muted,14)
    ui.target(c,reload,"Reload",Action.Reload)
}
