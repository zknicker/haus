package catalog
import "kit:ui"

settings :: proc(c:^ui.Canvas, r:Regions, s:State, amount, toggle:cstring) {
    b := ui.inset(r.inspector,20)
    ui.label(c,{b.x,b.y,b.w,22},"Material",.Label)
    row := ui.box(b.x,b.y+32,b.w,36)
    ui.palette(c,Action.Palette,row,s.palette)
    ui.label(c,{b.x,b.y+94,b.w,22},amount,.Label)
    ui.slider(c,Action.Amount,{b.x,b.y+119,b.w,32},s.amount,amount)
    ui.fill(c,{b.x,b.y+172,b.w,1},.Line)
    ui.switcher(c,Action.Toggle,{b.x,b.y+189,b.w,32},toggle,s.toggle != 0)
    ui.label(c,{b.x,b.y+249,b.w,22},"Playback",.Label)
    speeds := [?]cstring{"0.5×","1×","2×"}
    ui.segments(c,Action.Speed,{b.x,b.y+281,b.w,34},speeds[:],s.speed)
}

variant :: proc(c:^ui.Canvas, r:Regions, s:State, names:[]cstring, i:int) -> ui.Box {
    gap:f32 = len(names) > 8 && r.variants.w < 880 ? 6 : 14
    b := ui.columns(r.variants,i,len(names),gap)
    active := i32(i) == s.variant
    ui.fill(c,b,active ? .Raised : .Surface,16)
    ui.stroke(c,b,active ? .Focus : .Line,16)
    ui.label(c,{b.x,b.y+b.h-43,b.w,25},names[i],.Label,active ? .Text : .Muted,.Center)
    ui.target(c,b,names[i],Action.Variant,i32(i),.Tab,active,radius=16)
    return {b.x,b.y,b.w,b.h-32}
}

options :: proc(c:^ui.Canvas, r:Regions, s:State, toggle:cstring, choices:[]cstring) {
    b := ui.inset(r.inspector,20)
    ui.label(c,{b.x,b.y,b.w,24},"Size",.Label)
    sizes := [?]cstring{"S","M","L"}
    ui.segments(c,Action.Size,{b.x,b.y+36,b.w,36},sizes[:],s.size)
    ui.switcher(c,Action.Toggle,{b.x,b.y+92,b.w,40},toggle,s.toggle != 0)
    ui.fill(c,{b.x,b.y+150,b.w,1},.Line)
    ui.label(c,{b.x,b.y+168,b.w,24},"Variant",.Label)
    // Keep the 34pt pitch while it fits. Many variants tighten it so the last row stays inside the inspector.
    pitch := f32(34)
    if len(choices) > 1 { pitch = clamp(f32(int((b.h-198-32)/f32(len(choices)-1))),22,34) }
    for name,i in choices {
        row := ui.box(b.x,b.y+198+f32(i)*pitch,b.w,min(f32(32),pitch))
        active := i32(i) == s.variant
        ui.symbol(c,{b.x,row.y,17,row.h},active ? "checkmark.circle.fill" : "circle",active ? .Text : .Muted,14)
        ui.label(c,{b.x+26,row.y,b.w-26,row.h},name)
        ui.target(c,row,name,Action.Choose,i32(i),.Radio,active)
    }
}
