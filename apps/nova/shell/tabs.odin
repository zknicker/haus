package shell
import "kit:ui"

Tab_Row :: struct { count, active, back, forward: i32 }

draw_tabs :: proc(c:^ui.Canvas, row:ui.Box, tabs:Tab_Row) {
    x, y := row.x, row.y+12
    ui.fill(c,{x,row.y+row.h-1,row.w,1},.Line)
    back, forward := ui.box(x+12,y,32,34), ui.box(x+44,y,32,34)
    ui.symbol(c,back,"chevron.left",tabs.back > 0 ? .Text : .Line,14)
    ui.symbol(c,forward,"chevron.right",tabs.forward > 0 ? .Text : .Line,14)
    if tabs.back > 0 { ui.target(c,back,"Back",Action.Back) }
    if tabs.forward > 0 { ui.target(c,forward,"Forward",Action.Forward) }

    area := row.w-142
    visible := clamp(i32(area/38),1,tabs.count)
    first := clamp(tabs.active-visible/2,0,tabs.count-visible)
    width := min(f32(184),area/f32(visible))
    for i in first..<first+visible {
        tab := ui.box(x+84+f32(i-first)*width,y,width-4,34)
        active := i == tabs.active
        if active { ui.fill(c,tab,.Raised,10) }
        if tabs.count > 1 && (tab.w >= 110 || active && tab.w >= 66) {
            tab.w -= 30
            close := ui.box(tab.x+tab.w,y,30,34)
            ui.symbol(c,close,"xmark",.Muted,10)
            ui.target(c,close,"Close",Action.Close_Tab,i)
        }
        mark := tab.w >= 64 ? ui.box(tab.x+10,y,18,34) : tab
        ui.symbol(c,mark,"number",active ? .Accent : .Muted,13)
        if tab.w >= 64 { ui.value(c,{tab.x+33,y,tab.w-36,34},"tab",i,.Label,active ? .Text : .Muted) }
        ui.target(c,tab,"Tab",Action.Select_Tab,i)
    }
    reload := ui.box(x+row.w-48,y,32,34)
    ui.symbol(c,reload,"arrow.clockwise",.Muted,14)
    ui.target(c,reload,"Reload",Action.Reload)
}
