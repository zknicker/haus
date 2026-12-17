package presence
import "kit:ui"
import "gallery:catalog"

states := [?]cstring{"Thinking","Listening","Speaking","Idle"}

story :: proc() -> catalog.Example {
    return {"Presence","circle.hexagongrid","A living identity that responds to an agent’s activity.",.Agents,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    b := r.preview
    if s.toggle != 0 { ui.effect(c,ui.inset(b,2),.Grid,s.palette) }
    d := min(b.h-85,b.w-110)
    ui.effect(c,ui.center(b,d,d,-22),.Orb,s.palette,s.variant,f32(s.amount)/100)
    ui.label(c,{b.x,b.y+b.h-76,b.w,26},"Luna",.Heading,.Text,.Center)
    ui.label(c,{b.x,b.y+b.h-49,b.w,20},states[s.variant],.Body,.Muted,.Center)
    catalog.settings(c,r,s,"Intensity","Show grid")
    for _,i in states {
        tile := catalog.variant(c,r,s,states[:],i)
        ui.effect(c,ui.center(tile,tile.h,tile.h),.Orb,s.palette,i32(i),f32(s.amount)/100)
    }
}
