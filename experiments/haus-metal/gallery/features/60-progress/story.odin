package progress
import "gallery:ui"

states := [?]cstring{"Running","Waiting","Complete","Failed"}
colors := [?]ui.Ink{.Accent,.Warning,.Success,.Danger}

story :: proc() -> ui.Example {
    return {"Progress","chart.bar","Track a task through completion and recovery.",.Controls,draw}
}

draw :: proc(c:^ui.Canvas,r:ui.Regions,s:ui.State) {
    p := ui.center(r.preview,r.preview.w*0.66,8)
    ui.label(c,{p.x,p.y-42,p.w,24},"Indexing files",.Label)
    ui.label(c,{p.x,p.y-42,p.w,24},states[s.variant],.Label,colors[s.variant],.Right)
    ui.fill(c,p,.Raised,4)
    p.w *= s.variant == 2 ? 1 : f32(s.amount)/100
    ui.fill(c,p,colors[s.variant],4)
    if s.toggle != 0 && s.variant == 0 {
        ui.effect(c,p,.Pulse,s.palette)
    }
    b := ui.inset(r.inspector,20)
    ui.label(c,{b.x,b.y,b.w,24},"Completion",.Label)
    ui.slider(c,{b.x,b.y+30,b.w,40},s.amount,"Completion")
    ui.switcher(c,{b.x,b.y+94,b.w,36},"Animate progress",s.toggle != 0)
    for _,i in states {
        tile := ui.variant(c,r,s,states[:],i)
        bar := ui.center(tile,tile.w-56,6)
        ui.fill(c,bar,.Raised,3)
        if i != 2 { bar.w *= 0.65 }
        ui.fill(c,bar,colors[i],3)
    }
}
