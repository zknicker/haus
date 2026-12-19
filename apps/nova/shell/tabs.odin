package shell
import "kit:ui"

Tab_Mark :: enum i32 { Home, Section, Task, Channel, Captain, Avatar, Web, Inbox, Work, Drive, Activity }
Tab_Row :: struct { count, active, back, forward: i32 }

draw_tabs :: proc(c:^ui.Canvas, pane:ui.Box, band:f32, tabs:Tab_Row, web,focused:bool, marks:[^]Tab_Mark = nil) {
    x := max(band,pane.x)+ui.SPACE*2
    y :: (ui.BAND_HEIGHT-ui.TAB_HEIGHT)/2
    area := pane.x+pane.w-x-ui.TAB_HEIGHT-ui.SPACE*2
    visible := clamp(i32(area/38),1,tabs.count)
    first := clamp(tabs.active-visible/2,0,tabs.count-visible)
    width := min(f32(ui.TAB_WIDTH+ui.TAB_GAP),area/f32(visible))
    for i in first..<first+visible {
        tab := ui.box(x+f32(i-first)*width,y,width-ui.TAB_GAP,ui.TAB_HEIGHT)
        active := i == tabs.active
        closable := tab.w >= 110 || active && tab.w >= 56
        icon:cstring = "Globe02Icon"
        portrait:cstring
        if !web {
            switch marks[i] {
            case .Home: icon = "Home01Icon"
            case .Section: icon = "square.grid.2x2"
            case .Task: icon = "Task01Icon"
            case .Channel: icon = "number"
            case .Captain: icon = "person.crop.square"
            case .Avatar: portrait = "captain"
            case .Web: icon = "Globe02Icon"
            case .Inbox: icon = "InboxIcon"
            case .Work: icon = "CheckListIcon"
            case .Drive: icon = "File01Icon"
            case .Activity: icon = "Activity03Icon"
            }
        }
        if i > first && !active && i-1 != tabs.active {
            ui.fill(c,{tab.x-ui.TAB_GAP/2,10,1,16},.Card_Edge)
        }
        ui.tab(c,tab,"Tab",icon,web ? Action.Select_Page : Action.Select_Tab,
            web ? Action.Close_Page : Action.Close_Tab,i,active,closable,focused,web ? "page" : "tab",portrait=portrait)
    }
    plus := ui.box(x+width*f32(visible),y,ui.TAB_HEIGHT,ui.TAB_HEIGHT)
    ui.icon_button(c,plus,"New tab","Add01Icon",Action.New_Tab,i32(web),ink=.Muted)
}
