package progress
import "kit:ui"
import "gallery:catalog"

states := [?]cstring{"Running","Waiting","Complete","Failed"}
colors := [?]ui.Ink{.Accent,.Warning,.Success,.Danger}

story :: proc() -> catalog.Example {
    return {"Progress","chart.bar","Inspect an update’s progress before and after its size is known.",.Controls,draw}
}

draw :: proc(c:^ui.Canvas,r:catalog.Regions,s:catalog.State) {
    p := ui.center(r.preview,r.preview.w*0.66,ui.SPACE)
    ui.label(c,{p.x,p.y-33,p.w-62,24},"Downloading Haus App",.Label)
    moving := s.toggle!=0 && s.paused==0 && s.reduce_motion==0
    if s.variant==1 {
        ui.fill(c,p,.Raised,ui.RADIUS*0.25)
        ui.fill(c,{p.x,p.y,p.w*0.4,p.h},.Accent,ui.RADIUS*0.25)
        if moving { ui.effect(c,{p.x,p.y+1,p.w,p.h-2},.Pulse) }
        ui.push(c,{box=p,kind=.Readout,text="Downloading Haus App",value=-1,role=.Progress})
    } else {
        amount := s.variant==2 ? i32(100) : s.amount
        ui.progress(c,p,"Downloading Haus App",amount,colors[s.variant])
        ui.push(c,{box={p.x+p.w-58,p.y-33,58,24},kind=.Percent,ink=.Muted,value=amount})
        if moving && s.variant==0 {
            ui.effect(c,{p.x,p.y+1,p.w*f32(amount)/100,p.h-2},.Pulse)
        }
    }
    ui.label(c,{p.x,p.y+15,p.w,24},states[s.variant],.Detail,colors[s.variant])
    b := ui.inset(r.inspector,20)
    ui.label(c,{b.x,b.y,b.w,24},"Completion",.Label)
    ui.slider(c,catalog.Action.Amount,{b.x,b.y+30,b.w,40},s.amount,"Completion")
    ui.switcher(c,catalog.Action.Toggle,{b.x,b.y+94,b.w,36},"Animate progress",s.toggle != 0)
    for _,i in states {
        tile := catalog.variant(c,r,s,states[:],i)
        bar := ui.center(tile,tile.w-56,ui.SPACE)
        ui.fill(c,bar,.Raised,ui.RADIUS*0.25)
        if i != 2 { bar.w *= 0.65 }
        ui.fill(c,bar,colors[i],ui.RADIUS*0.25)
    }
}
