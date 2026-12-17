package ui

Button :: enum { Primary, Secondary, Outline, Danger, Ghost, Danger_Soft, Tertiary }

button :: proc(c:^Canvas, action:$A, b:Box, text:cstring, style:Button = .Primary,
               disabled:bool = false, interactive:bool = true, value:i32 = 0, round:bool = false) {
    radius := round ? b.h/2 : min(b.h/2,f32(BUTTON_RADIUS))
    fg: Ink = disabled ? .Muted : .Text
    switch style {
    case .Primary:
        fill(c,b,disabled ? .Disabled_Accent : .Accent,radius)
        fg = .On_Accent
    case .Danger:
        fill(c,b,disabled ? .Disabled_Danger : .Danger,radius)
        fg = .On_Danger
    case .Outline, .Danger_Soft:
        stroke(c,b,.Outline,radius)
        if style == .Danger_Soft && !disabled { fg = .Danger_Text }
    case .Secondary: fill(c,b,.Raised,radius)
    case .Tertiary: fill(c,b,.Secondary,radius)
    case .Ghost:
    }
    label(c,b,text,.Label,fg,.Center)
    if interactive { target(c,b,text,action,value,enabled=!disabled,radius=radius) }
}

icon_button :: proc(c:^Canvas, b:Box, name,icon:cstring, action:$A, value:i32 = 0,
                    ink:Ink = .Text, enabled:bool = true, role:Role = .Button, selected:bool = false) {
    symbol(c,b,icon,enabled ? ink : .Muted,14)
    target(c,b,name,action,value,role,selected,enabled,b.h/2)
}

segments :: proc(c:^Canvas, action:$A, b:Box, names:[]cstring, active:i32) {
    fill(c,b,.Raised,BUTTON_RADIUS+3)
    for name,i in names {
        choice := columns(inset(b,3),i,len(names),2)
        selected := i32(i) == active
        if selected { fill(c,choice,.Segment,BUTTON_RADIUS) }
        label(c,choice,name,.Label,selected ? .Text : .Muted,.Center)
        target(c,choice,name,action,i32(i),.Tab,selected)
    }
}

switcher :: proc(c:^Canvas, action:$A, b:Box, text:cstring, on:bool, scale:f32 = 1, value:i32 = 0) {
    label(c,{b.x,b.y,b.w-42*scale,b.h},text,.Detail)
    track := box(b.x+b.w-34*scale,b.y+(b.h-20*scale)/2,34*scale,20*scale)
    fill(c,track,on ? .Text : .Raised,10*scale)
    fill(c,{track.x+(on ? 16 : 2)*scale,track.y+2*scale,16*scale,16*scale},on ? .Base : .Surface,8*scale)
    target(c,b,text,action,value,.Switch,on)
}

choice :: proc(c:^Canvas, b:Box, text:cstring, action:$A, value:i32, on:bool, radio:bool = false, scale:f32 = 1) {
    d := 16*scale
    mark := box(b.x,b.y+(b.h-d)/2,d,d)
    radius := radio ? d/2 : 5*scale
    if on {
        fill(c,mark,.Text,radius)
        if radio { fill(c,inset(mark,d/4),.Base,d/4) }
        else { symbol(c,mark,"checkmark",.Base,10*scale) }
    } else {
        stroke(c,mark,.Muted,radius)
    }
    label(c,{b.x+d+9,b.y,b.w-d-9,b.h},text,.Detail)
    target(c,b,text,action,value,radio ? .Radio : .Check,on)
}

slider :: proc(c:^Canvas, action:$A, b:Box, amount:i32, text:cstring) {
    push(c, {box={b.x+b.w-54,b.y-26,54,22},kind=.Percent,ink=.Muted,value=amount})
    track := box(b.x+7,b.y+b.h/2-2,b.w-14,4)
    fill(c,track,.Raised,2)
    track.w *= f32(amount)/100
    fill(c,track,.Text,2)
    knob := box(track.x+track.w-7,track.y-5,14,14)
    fill(c,knob,.Surface,7)
    stroke(c,knob,.Muted,7)
    target(c,b,text,action,amount,.Slider)
}

palette_names := [?]cstring{"Iris","Tide","Citrus","Ember","Orchid"}

palette :: proc(c:^Canvas, action:$A, b:Box, selected:i32) {
    for name,i in palette_names {
        cell := columns(b,i,len(palette_names),4)
        effect(c,center(cell,26,26),.Swatch,i32(i))
        if i32(i) == selected { stroke(c,center(cell,34,34),.Text,17) }
        target(c,cell,name,action,i32(i),.Radio,i32(i)==selected)
    }
}
