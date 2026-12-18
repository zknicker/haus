package catalog
import "kit:ui"
import "core:math/bits"

#assert(len(ui.reactions) <= 64)

reacted :: proc(s:State,i:int) -> bool { return s.reactions & (1<<uint(i)) != 0 }

toggle_reaction :: proc(s:^State,value:i32) {
    count := int(bits.count_ones(s.reactions))
    if reacted(s^,int(value)) {
        for id,i in s.reaction_order[:count] {
            if id != value { continue }
            copy(s.reaction_order[i:],s.reaction_order[i+1:count])
            break
        }
    } else {
        s.reaction_order[count] = value
    }
    s.reactions ~= 1<<u32(value)
}

reaction_strip :: proc(c:^ui.Canvas,b:ui.Box,s:State) -> ui.Box {
    step:f32 = s.preview < 0 ? 30 : 19
    count:i32
    append_face :: proc(c:^ui.Canvas,b:ui.Box,s:State,step:f32,count:^i32,id:i32,peer:bool) {
        if count^ < 4 {
            item := ui.reactions[id]
            box := ui.box(b.x+f32(count^)*step,b.y+1,24,24)
            ui.reaction(c,box,peer ? "Thumbs up from Tiny" : item.name,item.emoji,Action.React,id,
                        reacted(s,int(id)),count^,key=peer ? -1 : 0)
        }
        count^ += 1
    }
    // Group the viewer's thumbs-up with Tiny's. Other emoji follow first arrival.
    if s.toggle!=0 {
        append_face(c,b,s,step,&count,0,true)
        if reacted(s,0) { append_face(c,b,s,step,&count,0,false) }
    }
    for i in 0..<int(bits.count_ones(s.reactions)) {
        id := s.reaction_order[i]
        if s.toggle==0 || id!=0 { append_face(c,b,s,step,&count,id,false) }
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
