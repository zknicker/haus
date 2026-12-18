package catalog
import "kit:ui"

#assert(len(ui.reactions) <= 64)

reacted :: proc(s:State,i:int) -> bool { return s.reactions & (1<<uint(i)) != 0 }

reaction_strip :: proc(c:^ui.Canvas,b:ui.Box,s:State) -> ui.Box {
    // Each actor gets a separate sticker, even for the same emoji.
    step:f32 = s.preview < 0 ? 30 : 19
    count:i32
    for item,i in ui.reactions {
        active := reacted(s,i)
        for author in 0..<2 {
            peer := author==0
            if peer ? (s.toggle==0 || i!=0) : !active { continue }
            if count < 4 {
                box := ui.box(b.x+f32(count)*step,b.y+1,24,24)
                ui.reaction(c,box,peer ? "Thumbs up from Tiny" : item.name,item.emoji,Action.React,i32(i),active,count,key=peer ? -1 : 0)
            }
            count += 1
        }
    }
    if count <= 4 { return {} }
    more := ui.box(b.x+step*4+3,b.y+3,34,20)
    ui.fill(c,more,.Raised,10)
    ui.value(c,more,"overflow",count-4,.Caption,.Text,.Center)
    ui.target(c,more,"More reactions",Action.Panel,1,.Popup,radius=10,key=-1)
    return more
}

reaction_picker :: proc(c:^ui.Canvas,r:Regions,s:State,anchor:ui.Box) {
    ui.reaction_picker(c,window(r),anchor,s.reactions,Action.React)
}

reaction_grid :: proc(c:^ui.Canvas,grid:ui.Box,s:State,single:bool = false) {
    active := single ? u64(1)<<uint(s.selection) : s.reactions
    ui.reaction_grid(c,grid,active,single ? Action.Select : Action.React)
}
