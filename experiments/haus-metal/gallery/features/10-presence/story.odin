package presence
import "gallery:ui"

states := [?]cstring{"Thinking","Listening","Speaking","Idle"}

story :: proc() -> ui.Example {
    return {"Presence","circle.hexagongrid","A living identity that responds to an agent’s activity.",.Agents,draw}
}

draw :: proc(c:^ui.Canvas, r:ui.Regions, s:ui.State) {
    b := r.preview
    if s.toggle != 0 { ui.effect(c,ui.inset(b,2),.Grid,s.palette) }
    d := min(b.h-85,b.w-110)
    ui.effect(c,ui.center(b,d,d,-22),.Orb,s.palette,s.variant,f32(s.amount)/100)
    ui.label(c,{b.x,b.y+b.h-76,b.w,26},"Luna",.Heading,.Text,.Center)
    ui.label(c,{b.x,b.y+b.h-49,b.w,20},states[s.variant],.Body,.Muted,.Center)
    ui.settings(c,r,s,"Intensity","Show grid")
    for _,i in states {
        tile := ui.variant(c,r,s,states[:],i)
        ui.effect(c,ui.center(tile,120,120),.Orb,s.palette,i32(i),f32(s.amount)/100)
    }
}
