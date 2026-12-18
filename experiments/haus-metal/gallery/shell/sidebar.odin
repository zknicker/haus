package shell
import "kit:ui"
import "gallery:catalog"
import "base:runtime"
import "registry:examples"

// The menu, type-ahead search and scrolling sidebar use the same ordered index.
@(export)
gallery_index :: proc "c" (commands:[^]ui.Command, capacity:i32) -> i32 {
    context = runtime.default_context()
    c := ui.Canvas{output=commands[:capacity]}
    list := examples.all()
    for _,group in catalog.group_names {
        ui.menu_header(&c,catalog.layer(catalog.Group(group)))
        for page,i in list {
            if int(page.group) == group { ui.target(&c,{},page.title,catalog.Action.Open,i32(i),.Row) }
        }
    }
    return i32(c.count)
}

sidebar :: proc(c:^ui.Canvas,s:^catalog.State,b:ui.Box,rows:[]i32,first:i32) {
    ui.fill(c,b,.Surface)
    ui.fill(c,{b.w-1,0,1,b.h},.Line)
    ui.symbol(c,{17,14,24,28},"house.fill",.Text,18)
    ui.label(c,{49,14,140,28},"Haus",.Heading)
    search := ui.box(12,56,b.w-24,31)
    ui.fill(c,search,.Raised,search.h/2,.Round)
    ui.symbol(c,{20,56,18,31},"magnifyingglass",.Muted,13)
    ui.control_frame(c,search,catalog.Action.Search,search.h/2,.Round)
    ui.target(c,{44,60,b.w-99,23},"Find component",catalog.Action.Search,0,.Search)
    list := examples.all()
    shortcut:cstring = list[s.page].group == .Shell && s.toggle!=0 ? "⇧⌘K" : "⌘K"
    ui.label(c,{b.w-59,56,38,31},shortcut,.Caption,.Muted,.Right)
    y:f32 = 98
    group := -1
    last := first
    for idx in first..<i32(len(rows)) {
        i := rows[idx]
        page := list[i]
        next := int(page.group)
        if group != next {
            if group != -1 { y += 8 }
            if y+62 > b.h-34 { break }
            ui.label(c,{21,y,b.w-38,25},catalog.group_names[next],.Caption,.Muted)
            group = next
            y += 28
        }
        if y+32 > b.h-34 { break }
        cell := ui.box(10,y,b.w-20,31)
        active := i == s.page
        if active { ui.fill(c,cell,.Raised,ui.BUTTON_RADIUS) }
        ui.symbol(c,{19,y,20,31},page.icon,active ? .Text : .Muted,14)
        ui.label(c,{46,y,b.w-58,31},page.title,active ? .Label : .Detail)
        ui.target(c,cell,page.title,catalog.Action.Open,i,.Row,active)
        y += 33
        last = idx+1
    }
    if len(rows) == 0 {
        ui.label(c,{16,112,b.w-32,24},"No matching examples",.Detail,.Muted,.Center)
    } else if first > 0 || last < i32(len(rows)) {
        unit := (b.h-135)/f32(len(rows))
        ui.fill(c,{b.w-6,98+f32(first)*unit,3,f32(last-first)*unit},.Outline,1.5,.Round)
    }
    ui.label(c,{22,b.h-33,b.w-44,22},"⌘1–0    Quick access",.Caption,.Muted)
}
