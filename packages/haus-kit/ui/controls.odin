package ui

button :: proc(c:^Canvas, action:$A, b:Box, text:cstring, ink:Ink = .Accent, disabled:bool = false, interactive:bool = true) {
    fill(c,b,ink,9)
    if ink == .Surface { stroke(c,b,.Line,9) }
    fg: Ink = .On_Accent
    if ink == .Surface || ink == .Raised { fg = .Text }
    if disabled { fg = .Muted }
    label(c,b,text,.Label,fg,.Center)
    if !disabled && interactive { target(c,b,text,action) }
}

segments :: proc(c:^Canvas, action:$A, b:Box, names:[]cstring, active:i32) {
    fill(c,b,.Raised,9)
    for name,i in names {
        choice := columns(inset(b,3),i,len(names),2)
        selected := i32(i) == active
        if selected { fill(c,choice,.Surface,7); stroke(c,choice,.Line,7) }
        label(c,choice,name,.Label,selected ? .Text : .Muted,.Center)
        target(c,choice,name,action,i32(i))
    }
}

switcher :: proc(c:^Canvas, action:$A, b:Box, text:cstring, on:bool, scale:f32 = 1) {
    label(c,b,text,.Body)
    track := box(b.x+b.w-38*scale,b.y+(b.h-23*scale)/2,38*scale,23*scale)
    fill(c,track,on ? .Accent : .Line,12*scale)
    fill(c,{track.x+(on ? 18 : 3)*scale,track.y+3*scale,17*scale,17*scale},.On_Accent,9*scale)
    target(c,b,text,action)
}

slider :: proc(c:^Canvas, action:$A, b:Box, amount:i32, text:cstring) {
    push(c, {{b.x+b.w-54,b.y-26,54,22},.Percent,.Muted,0,amount,0,nil})
    track := box(b.x+7,b.y+b.h/2-2,b.w-14,4)
    fill(c,track,.Line,2)
    track.w *= f32(amount)/100
    fill(c,track,.Accent,2)
    knob := box(track.x+track.w-7,track.y-5,14,14)
    fill(c,knob,.On_Accent,7)
    stroke(c,knob,.Accent,7)
    target(c,b,text,action,amount)
}

palette_names := [?]cstring{"Iris","Tide","Citrus","Ember","Orchid"}

palette :: proc(c:^Canvas, action:$A, b:Box, selected:i32) {
    for name,i in palette_names {
        cell := columns(b,i,len(palette_names),4)
        effect(c,center(cell,26,26),.Swatch,i32(i))
        if i32(i) == selected { stroke(c,center(cell,34,34),.Text,17) }
        target(c,cell,name,action,i32(i))
    }
}
