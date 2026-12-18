package feature_45_range
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Slider","Stepper","Meter","Cell slider"}
icons := [?]cstring{"slider.horizontal.3","plusminus","gauge.medium","slider.horizontal.below.rectangle"}
efforts := [?]cstring{"Low","Medium","High"}

story :: proc() -> catalog.Example {
    return {"Sliders & steppers","slider.horizontal.3","Drag to adjust a value, use arrow keys or step through a count.",.Controls,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    p := catalog.inspector(c,r,s,names[:],"Control")
    if s.variant != 1 { catalog.hint(c,p,"← →","Adjust slider") }
    b := ui.center(r.preview,326,76)
    if s.variant==1 {
        ui.label(c,{b.x,b.y,b.w,23},"Parallel Tasks",.Label)
        group := ui.box(b.x,b.y+33,164,39)
        ui.stroke(c,group,.Outline,group.h/2,.Round)
        ui.icon_button(c,{b.x+3,b.y+35,35,35},"Decrease","minus",A.Step,-1,enabled=s.step>0)
        ui.value(c,{b.x+72,b.y+33,42,39},"count",s.step+1,.Mono)
        ui.icon_button(c,{b.x+126,b.y+35,35,35},"Increase","plus",A.Step,1,enabled=s.step<7)
    } else if s.variant==2 {
        usage_meter(c,b,s.amount)
        ui.slider(c,A.Amount,{p.x,p.y+80,p.w,32},s.amount,"Amount")
    } else {
        ui.switcher(c,A.Toggle,{p.x,p.y+46,p.w,32},"Enabled",s.toggle!=0)
        if s.variant == 0 {
            steps := i32(len(efforts)-1)
            index := (s.amount*steps+50)/100
            position := (index*100+steps/2)/steps
            ui.settings_slider(c,b,"Reasoning",A.Amount,position,steps,efforts[index],s.toggle!=0)
        } else {
            ui.settings_slider(c,{b.x,b.y+21,b.w,9*ui.SPACE},"Image opacity",A.Amount,s.amount,100,enabled=s.toggle!=0)
        }
    }
}

usage_meter :: proc(c:^ui.Canvas,b:ui.Box,amount:i32) {
    row := b
    ui.photo(c,{row.x,row.y,26,26},"blippy",ui.identity_radius(26))
    ui.label(c,{row.x+38,row.y,row.w-100,24},"Blippy",.Label)
    ui.push(c,{box={row.x+row.w-52,row.y,52,24},kind=.Percent,ink=.Muted,value=amount})
    track := ui.box(row.x+38,row.y+27,row.w-38,ui.SPACE)
    ui.fill(c,track,.Raised,ui.RADIUS*0.25)
    ui.fill(c,{track.x,track.y,track.w*f32(amount)/100,track.h},.Accent,ui.RADIUS*0.25)
    // Readouts with a measured amount are passive meters, not operation progress.
    ui.push(c,{box=track,kind=.Readout,option=i32(A.Amount),
        text="Blippy’s week against the busiest Captain’s",value=amount,role=.Progress})
}
