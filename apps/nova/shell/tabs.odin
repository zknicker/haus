package shell
import "kit:ui"

Tab_Row :: struct { count, active, back, forward: i32 }

draw_tabs :: proc(c:^ui.Canvas, row:ui.Box, tabs:Tab_Row, web, focused:bool) {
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
    width := min(f32(184),area/f32(visible))
    for i in first..<first+visible {
        tab := ui.box(x+start+f32(i-first)*width,y,width-4,34)
        active := i == tabs.active
        if active { ui.fill(c,tab,focused ? .Raised : .Surface,10) }
        if (web || tabs.count > 1) && (tab.w >= 110 || active && tab.w >= 66) {
            tab.w -= 30
            close := ui.box(tab.x+tab.w,y,30,34)
            ui.symbol(c,close,"xmark",.Muted,10)
            ui.target(c,close,"Close",web ? Action.Close_Page : Action.Close_Tab,i)
        }
        mark := tab.w >= 64 ? ui.box(tab.x+10,y,18,34) : tab
        if web || tab.w < 64 { ui.symbol(c,mark,web ? "globe" : "bubble.left",active && focused ? .Accent : .Muted,13) }
        if tab.w >= 64 {
            inset:f32 = web ? 33 : 12
            ui.value(c,{tab.x+inset,y,tab.w-inset-3,34},web ? "page" : "tab",i,.Label,active ? .Text : .Muted)
        }
        ui.target(c,tab,"Tab",web ? Action.Select_Page : Action.Select_Tab,i)
    }
    if web { return }
    home := ui.box(x+start+width*f32(visible),y,32,34)
    ui.symbol(c,home,"square.and.pencil",.Muted,14)
    ui.target(c,home,"New Task",Action.New_Task)
    reload := ui.box(x+row.w-48,y,32,34)
    ui.symbol(c,reload,"arrow.clockwise",.Muted,14)
    ui.target(c,reload,"Reload",Action.Reload)
}
