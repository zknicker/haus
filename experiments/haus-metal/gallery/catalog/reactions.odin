package catalog
import "kit:ui"

#assert(len(ui.reactions) <= 64)

reacted :: proc(s:State,i:int) -> bool { return s.reactions & (1<<uint(i)) != 0 }

reaction_strip :: proc(c:^ui.Canvas,b:ui.Box,s:State) {
    x := b.x
    for reaction,i in ui.reactions {
        active := reacted(s,i)
        other := s.toggle != 0 && i == 0
        if !(active || other) { continue }
        if x+90 > b.x+b.w {
            ui.icon_button(c,{x,b.y,33,26},"More reactions","ellipsis",Action.Panel,1)
            break
        }
        ui.reaction(c,{x,b.y,44,26},reaction.name,reaction.emoji,Action.React,i32(i),active,other && active ? "2" : "1")
        x += 47
    }
}

reaction_grid :: proc(c:^ui.Canvas,b:ui.Box,s:State,single:bool = false) {
    for reaction,i in ui.reactions {
        slot := ui.columns({b.x,b.y+f32(i/8)*48,b.w,41},i%8,8,7)
        ui.reaction(c,slot,reaction.name,reaction.emoji,single ? Action.Select : Action.React,
            i32(i),single ? s.selection==i32(i) : reacted(s,i))
    }
}

reaction_picker :: proc(c:^ui.Canvas,r:Regions,s:State) {
    panel := dialog(c,r,"Reactions",422,378)
    ui.label(c,{panel.x,panel.y,panel.w-36,30},"Add a reaction",.Subtitle)
    reaction_grid(c,{panel.x,panel.y+48,panel.w,280},s)
    ui.icon_button(c,{panel.x+panel.w-32,panel.y,32,32},"Close reactions","xmark",Action.Panel)
}
