package feature_54_usage
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Tasks","Messages","Files"}
icons := [?]cstring{"checklist","bubble.left","doc"}
week := [?]cstring{"Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"}
days := [?]cstring{"M","T","W","T","F","S","S"}
values := [?][7]i32{{21,18,34,26,42,30,17},{39,50,45,49,59,23,31},{11,5,13,24,7,20,9}}

story :: proc() -> catalog.Example {
    return {"Usage & charts","chart.bar.xaxis","Inspect a day’s count with the keyboard or pointer and change the metric.",.Content,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    p := catalog.inspector(c,r,s,names[:],"Metric")
    catalog.hint(c,p,"← →","Inspect day")
    b := ui.center(r.preview,min(f32(444),r.preview.w-40),274)
    ui.card(c,b)
    d := ui.inset(b,20)
    points := values[s.variant]
    ui.label(c,{d.x,d.y,148,24},names[s.variant],.Label,.Muted)
    ui.label(c,{d.x+d.w-125,d.y,125,24},week[s.selection],.Detail,.Muted,.Right)
    ui.value(c,{d.x,d.y+25,122,40},"count",points[s.selection],.Title)
    for v,i in points {
        slot := ui.columns({d.x,d.y+78,d.w,154},i,7,10)
        on := i32(i)==s.selection
        height := f32(v)*2
        bar := ui.box(slot.x,slot.y+121-height,slot.w,height)
        ui.fill(c,bar,on ? .Accent : .Raised,5)
        ui.label(c,{slot.x,slot.y+128,slot.w,24},days[i],.Caption,on ? .Text : .Muted,.Center)
        ui.target(c,slot,week[i],A.Select,i32(i),.Radio,on)
    }
}
