package sidebar
import "kit:ui"

Kind :: enum i32 { Project, Captain, Section, Folder, Task }
Row :: struct { kind: Kind, unread, folded: i32 }
View :: struct { selected, rows, first, lifted, reveal: i32 }

draw :: proc(c:^ui.Canvas, s:^View, area:ui.Box, rows:[^]Row, action:$A) {
    ui.fill(c,{area.x+area.w-1,0,1,area.y+area.h},.Line)
    visible := max(i32((area.h-10)/36),1)
    s.first = clamp(s.first,0,max(s.rows-visible,0))
    if s.reveal >= 0 { s.first = clamp(s.first, s.reveal-visible+1, s.reveal) }
    for i in s.first..<min(s.rows,s.first+visible) {
        y := area.y+f32(i-s.first)*36
        b := ui.box(area.x+9,y,area.w-19,34)
        row := rows[i]
        active := s.selected == i
        if active { ui.fill(c,b,.Raised,9) }
        if s.lifted == i {
            ui.fill(c,b,.Soft,9)
            ui.stroke(c,b,.Accent,9)
        }
        ui.target(c,b,"Sidebar",action,i)
        if row.kind == .Section || row.kind == .Folder {
            if row.kind == .Folder { ui.symbol(c,{area.x+17,y,22,34},"folder",.Muted,14) }
            left:f32 = row.kind == .Folder ? 45 : 19
            ui.value(c,{area.x+left,y,area.w-left-37,34},"row",i,.Caption,.Muted)
            ui.symbol(c,{area.x+area.w-35,y,17,34},row.folded != 0 ? "chevron.right" : "chevron.down",.Muted,10)
            continue
        }
        if row.kind == .Captain {
            ui.effect(c,{area.x+12,y+1,32,32},.Orb,1,3,0.8)
        } else if row.kind == .Task {
            ui.symbol(c,{area.x+17,y,22,34},"circle.dotted",active ? .Accent : .Muted,13)
        } else {
            ui.symbol(c,{area.x+17,y,22,34},"number",active ? .Accent : .Muted,14)
        }
        badge: f32
        if row.unread > 0 {
            badge = row.unread < 10 ? 20 : row.unread < 100 ? 26 : 34
            ui.fill(c,{area.x+area.w-18-badge,y+7,badge,20},.Accent,10)
            ui.value(c,{area.x+area.w-12-badge,y,badge,34},"unread",i,.Caption,.On_Accent)
        }
        ui.value(c,{area.x+45,y,area.w-68-badge,34},"row",i,.Label,active ? .Accent : .Text)
    }
}
