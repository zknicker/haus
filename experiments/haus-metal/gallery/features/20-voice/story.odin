package voice
import "gallery:ui"

modes := [?]cstring{"Silk","Signal","Echo","Quiet"}

story :: proc() -> ui.Example {
    return {"Voice","waveform","Audio visualizations driven by a simulated voice signal.",.Agents,draw}
}

draw :: proc(c:^ui.Canvas, r:ui.Regions, s:ui.State) {
    if s.toggle != 0 { ui.effect(c,ui.inset(r.preview,2),.Grid,s.palette) }
    ui.effect(c,ui.inset(r.preview,18),.Wave,s.palette,s.variant,f32(s.amount)/100)
    ui.settings(c,r,s,"Amplitude","Show grid")
    for _,i in modes {
        b := ui.variant(c,r,s,modes[:],i)
        ui.effect(c,ui.inset(b,10),.Wave,s.palette,i32(i),f32(s.amount)/100)
    }
}
