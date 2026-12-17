package ui

settings :: proc(c:^Canvas, r:Regions, s:State, amount, toggle:cstring) {
    b := inset(r.inspector,20)
    label(c,{b.x,b.y,b.w,22},"Material",.Label)
    row := box(b.x,b.y+32,b.w,36)
    palette(c,row,s.palette)
    label(c,{b.x,b.y+94,b.w,22},amount,.Label)
    slider(c,{b.x,b.y+119,b.w,32},s.amount,amount)
    fill(c,{b.x,b.y+172,b.w,1},.Line)
    switcher(c,{b.x,b.y+189,b.w,32},toggle,s.toggle != 0)
    label(c,{b.x,b.y+249,b.w,22},"Playback",.Label)
    speeds := [?]cstring{"0.5×","1×","2×"}
    segments(c,{b.x,b.y+281,b.w,34},speeds[:],s.speed,.Speed)
}

variant :: proc(c:^Canvas, r:Regions, s:State, names:[]cstring, i:int) -> Box {
    b := columns(r.variants,i,len(names),14)
    active := i32(i) == s.variant
    fill(c,b,active ? .Soft : .Surface,14)
    stroke(c,b,active ? .Accent : .Line,14)
    label(c,{b.x,b.y+b.h-43,b.w,25},names[i],.Label,active ? .Accent : .Text,.Center)
    target(c,b,names[i],.Variant,i32(i))
    return {b.x,b.y,b.w,b.h-32}
}

options :: proc(c:^Canvas, r:Regions, s:State, toggle:cstring, choices:[]cstring) {
    b := inset(r.inspector,20)
    label(c,{b.x,b.y,b.w,24},"Size",.Label)
    sizes := [?]cstring{"S","M","L"}
    segments(c,{b.x,b.y+36,b.w,36},sizes[:],s.size,.Size)
    switcher(c,{b.x,b.y+92,b.w,40},toggle,s.toggle != 0)
    fill(c,{b.x,b.y+150,b.w,1},.Line)
    label(c,{b.x,b.y+168,b.w,24},"Variant",.Label)
    for name,i in choices {
        row := box(b.x,b.y+198+f32(i)*34,b.w,32)
        active := i32(i) == s.variant
        symbol(c,{b.x,row.y,17,32},active ? "checkmark.circle.fill" : "circle",active ? .Accent : .Muted,14)
        label(c,{b.x+26,row.y,b.w-26,32},name)
        target(c,row,name,.Choose,i32(i))
    }
}
