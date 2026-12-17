package catalog
import "kit:ui"

#assert(len(ui.reactions) <= 64)

reacted :: proc(s:State,i:int) -> bool { return s.reactions & (1<<uint(i)) != 0 }

reaction_strip :: proc(c:^ui.Canvas,b:ui.Box,s:State) -> ui.Box {
    x := b.x
    for reaction,i in ui.reactions {
        active := reacted(s,i)
        other := s.toggle != 0 && i == 0
        if !(active || other) { continue }
        if x+90 > b.x+b.w {
            more := ui.box(x,b.y,33,26)
            ui.icon_button(c,more,"More reactions","ellipsis",Action.Panel,1)
            return more
        }
        ui.reaction(c,{x,b.y,44,26},reaction.name,reaction.emoji,Action.React,i32(i),active,other && active ? "2" : "1")
        x += 47
    }
    return {}
}

reaction_picker :: proc(c:^ui.Canvas,r:Regions,s:State,anchor:ui.Box) {
    panel := ui.popover(c,window(r),anchor,"Add a reaction",280,350)
    reaction_grid(c,ui.inset(panel,12),s)
}

reaction_grid :: proc(c:^ui.Canvas,grid:ui.Box,s:State,single:bool = false) {
    for item,i in ui.reactions {
        cell := ui.columns({grid.x,grid.y+f32(i/6)*38+2,grid.w,37},i%6,6,1)
        active := single ? s.selection==i32(i) : reacted(s,i)
        if active { ui.fill(c,cell,.Soft,8) }
        ui.label(c,cell,item.emoji,.Heading,.Text,.Center)
        ui.target(c,cell,item.name,single ? Action.Select : Action.React,i32(i),.Grid_Cell,active,radius=8)
    }
}

quick_reaction :: proc(c:^ui.Canvas,b:ui.Box,s:State,i:int) {
    item := ui.reactions[i]
    if reacted(s,i) { ui.fill(c,b,.Soft,b.h/2) }
    ui.label(c,b,item.emoji,b.h>23 ? .Subtitle : .Body,.Text,.Center)
    ui.target(c,b,item.action,Action.React,i32(i),.Button,reacted(s,i),radius=b.h/2)
}
