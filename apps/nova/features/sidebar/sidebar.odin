package sidebar
import "kit:ui"

Kind :: enum i32 { Project, Captain, Section, Folder, Task, Avatar, Project_Avatar, Working }
Row :: struct { kind: Kind, unread, folded: i32 }
View :: struct { selected, rows, first, lifted, reveal: i32 }

// Electron's sidebar rhythm: 30pt rows on a 31.5pt pitch and a 46pt section heading.
ROW :: 31.5
SECTION :: 46
PAD :: ui.COMPACT_SPACE*2
INSET :: ui.COMPACT_SPACE*3
ICON :: 24

height :: proc(row:Row) -> f32 { return row.kind == .Section ? SECTION : ROW }

// The earliest row from which everything through `last` still fits in `room`.
fit :: proc(rows:[^]Row, last:i32, room:f32) -> i32 {
    first, used := last, height(rows[last])
    for first > 0 && used+height(rows[first-1]) <= room {
        first -= 1
        used += height(rows[first])
    }
    return first
}

draw :: proc(c:^ui.Canvas, s:^View, area:ui.Box, rows:[^]Row, action,more:$A) {
    if s.rows <= 0 { return }
    room := area.h-2*PAD
    s.first = clamp(s.first,0,fit(rows,s.rows-1,room))
    if s.reveal >= 0 && s.reveal < s.rows { s.first = clamp(s.first,fit(rows,s.reveal,room),s.reveal) }
    y := area.y+PAD
    for i in s.first..<s.rows {
        h := height(rows[i])
        if i > s.first && y+h > area.y+area.h-PAD { break }
        draw_row(c,s,{area.x,y,area.w,h},rows[i],i,action,more)
        y += h
    }
}

draw_row :: proc(c:^ui.Canvas, s:^View, slot:ui.Box, row:Row, i:i32, action,more:$A) {
    right := slot.x+slot.w
    if row.kind == .Section {
        b := ui.box(slot.x+INSET,slot.y+18,slot.w-2*INSET,28)
        ui.target(c,b,"Sidebar",action,i)
        ui.value(c,{slot.x+13,b.y,slot.w-60,b.h},"row",i,.Detail,.Muted)
        if row.folded > 0 { ui.symbol(c,{right-37,b.y,17,b.h},"chevron.right",.Muted,10) }
        return
    }
    b := ui.box(slot.x+INSET,slot.y,slot.w-2*INSET,30)
    active := s.selected == i
    ui.mark_row(c,b,active,s.lifted == i)
    ui.target(c,b,"Sidebar",action,i)
    tile := ui.box(slot.x+INSET+ui.COMPACT_SPACE,b.y+(b.h-ICON)/2,ICON,ICON)
    text:f32 = 48
    switch row.kind {
    case .Folder:
        ui.symbol(c,tile,"folder",.Muted,14)
        ui.symbol(c,{right-37,b.y,17,b.h},row.folded != 0 ? "chevron.right" : "chevron.down",.Muted,10)
    case .Avatar, .Project_Avatar:
        ui.photo(c,tile,"sidebar-avatar",ui.identity_radius(ICON),i)
        if row.kind == .Avatar { text = 46 }
    case .Captain:
        ui.effect(c,tile,.Orb,1,3,0.8)
        text = 46
    case .Task, .Working:
        text = 13
    case .Project, .Section:
        ui.identity(c,tile,"number")
    }
    if row.unread > 0 {
        w:f32 = row.unread < 10 ? 16 : row.unread < 100 ? 22 : 30
        ui.badge(c,{right-30.5-w/2,b.y+(b.h-16)/2,w,16},i,"unread")
    }
    else if row.kind == .Working {
        ui.fill(c,{right-38.5,b.y+7,16,16},.Accent,8,.Round)
        ui.fill(c,{right-34.225,b.y+12.08,2.53,5.84},.On_Accent,1.265,.Round)
        ui.fill(c,{right-29.305,b.y+12.08,2.53,5.84},.On_Accent,1.265,.Round)
    }
    if !active && row.kind != .Folder {
        button := ui.box(right-42.5,b.y+3,24,24)
        start := ui.reveal(c,b)
        ui.fill(c,button,.Workspace,ui.BUTTON_RADIUS)
        ui.symbol(c,button,"MoreHorizontalIcon",.Muted,16)
        ui.end_reveal(c,start)
        ui.target(c,button,"More",more,i,.Popup,radius=ui.BUTTON_RADIUS)
    }
    // Titles stop short of the badge column whether or not a count is showing, as in Electron.
    style := row.unread > 0 ? ui.Style.Unread : ui.Style.Faded
    ui.value(c,{slot.x+text,b.y,slot.w-text-59,b.h},"row",i,style,.Text)
}
