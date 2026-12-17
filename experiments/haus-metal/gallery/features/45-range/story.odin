package feature_45_range
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Slider","Stepper","Meter"}
icons := [?]cstring{"slider.horizontal.3","plusminus","gauge.medium"}

story :: proc() -> catalog.Example {
    return {"Sliders & steppers","slider.horizontal.3","Drag to adjust a value, use arrow keys or step through a count.",.Controls,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    p := catalog.inspector(c,r,s,names[:],"Control")
    catalog.hint(c,p,"← →","Adjust slider")
    b := ui.center(r.preview,326,76)
    if s.variant==1 {
        ui.label(c,{b.x,b.y,b.w,23},"Parallel Tasks",.Label)
        ui.stroke(c,{b.x,b.y+33,164,39},.Outline,19)
        ui.icon_button(c,{b.x+3,b.y+35,35,35},"Decrease","minus",A.Step,-1,enabled=s.step>0)
        ui.value(c,{b.x+72,b.y+33,42,39},"count",s.step+1,.Mono)
        ui.icon_button(c,{b.x+126,b.y+35,35,35},"Increase","plus",A.Step,1,enabled=s.step<7)
    } else {
        ui.label(c,{b.x,b.y,b.w,23},s.variant==0 ? "Volume" : "Monthly usage",.Label)
        ui.slider(c,A.Amount,{b.x,b.y+30,b.w,32},s.amount,"Amount")
        if s.variant==2 {
            ui.progress(c,{b.x,b.y+94,b.w,8},"Usage",s.amount,s.amount>=90 ? .Danger : s.amount>=75 ? .Warning : .Success)
        }
    }
}
