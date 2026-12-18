package ui

Button :: enum { Primary, Secondary, Outline, Danger, Ghost, Danger_Soft, Tertiary }

button :: proc(c:^Canvas, action:$A, b:Box, text:cstring, style:Button = .Primary,
               disabled:bool = false, interactive:bool = true, value:i32 = 0, key:i32 = 0) {
    radius := min(min(b.w,b.h)/2,f32(BUTTON_RADIUS))
    start := begin_appearance(c,b,cast(Control_Appearance)style,radius,disabled,interactive)
    label(c,b,text,.Label,button_face(c,b,style,radius,.Squircle),.Center)
    end_appearance(c,start)
    if interactive { target(c,b,text,action,value,enabled=!disabled,radius=radius,key=key) }
}

icon_button :: proc(c:^Canvas, b:Box, name,icon:cstring, action:$A, value:i32 = 0,
                    ink:Ink = .Text, enabled:bool = true, role:Role = .Button, selected:bool = false,
                    style:Button = .Ghost, round:bool = false) {
    curve:Curve = round ? .Round : .Squircle
    radius := round ? min(b.w,b.h)/2 : min(min(b.w,b.h)/2,f32(BUTTON_RADIUS))
    start := begin_appearance(c,b,cast(Control_Appearance)style,radius,!enabled,curve=curve)
    face := button_face(c,b,style,radius,curve)
    symbol(c,b,icon,ink == .Text ? face : ink,16)
    end_appearance(c,start)
    target(c,b,name,action,value,role,selected,enabled,radius,curve)
}

// KitCopyButton draws the moving glyph inside the enabled target. Disabled buttons stay on the canvas.
copy_button :: proc(c:^Canvas, b:Box, action:$A, value:i32 = 0, enabled:bool = true) {
    start := begin_pressable_feedback(c,b,enabled,min(b.h/2,f32(BUTTON_RADIUS)))
    if !enabled { symbol(c,b,"square.on.square",.Muted,16) }
    end_pressable_feedback(c,start,"Copy",action,value)
}

// Use the selected neutral fill of Haus's ghost ToggleButton.
// An independent toggle: the Mac host owns it as a native switch, never a chip or a file row.
icon_toggle :: proc(c:^Canvas, b:Box, name,icon:cstring, action:$A, value:i32, selected:bool,
                   enabled:bool = true, round:bool = false) {
    icon_button(c,b,name,icon,action,value,enabled=enabled,role=.Switch,selected=selected,
        style=selected ? .Secondary : .Ghost,round=round)
}

begin_pressable_feedback :: proc(c:^Canvas, b:Box, enabled:bool = true, radius:f32 = BUTTON_RADIUS) -> int {
    return begin_appearance(c,b,.Pressable_Feedback,radius,!enabled)
}

end_pressable_feedback :: proc(c:^Canvas, start:int, name:cstring, action:$A, value:i32 = 0, role:Role = .Button) {
    end_appearance(c,start)
    if start >= len(c.output) { return }
    marker := c.output[start]
    target(c,marker.box,name,action,value,role,enabled=marker.selected & 1 == 0,radius=marker.radius)
}

button_face :: proc(c:^Canvas, b:Box, style:Button, radius:f32, curve:Curve) -> Ink {
    switch style {
    case .Primary:
        fill(c,b,.Accent,radius,curve)
        return .On_Accent
    case .Danger:
        fill(c,b,.Danger,radius,curve)
        return .On_Danger
    case .Outline, .Danger_Soft:
        stroke(c,b,.Outline,radius,curve)
        if style == .Danger_Soft { return .Danger_Text }
    case .Secondary, .Tertiary: fill(c,b,.Raised,radius,curve)
    case .Ghost:
    }
    return .Text
}

segments :: proc(c:^Canvas, action:$A, b:Box, names:[]cstring, active:i32) {
    fill(c,b,.Raised,BUTTON_RADIUS+SPACE)
    for name,i in names {
        choice := columns(inset(b,SPACE),i,len(names),2)
        selected := i32(i) == active
        if selected { fill(c,choice,.Segment,BUTTON_RADIUS) }
        label(c,choice,name,.Label,selected ? .Text : .Muted,.Center)
        target(c,choice,name,action,i32(i),.Tab,selected)
    }
}

Switch_Size :: enum { Sm, Md, Lg }

switcher :: proc(c:^Canvas, action:$A, b:Box, text:cstring, on:bool, size:Switch_Size = .Md,
                 value:i32 = 0, enabled:bool = true) {
    dimensions := [?][4]f32{{32,16,16.5,12},{40,20,22,16},{48,24,27.5,20}}
    width, height, thumb_width, thumb_height := dimensions[size][0], dimensions[size][1],
        dimensions[size][2], dimensions[size][3]
    label(c,{b.x,b.y,b.w-width-2*SPACE,b.h},text,.Detail)
    track := box(b.x+b.w-width,b.y+(b.h-height)/2,width,height)
    radius := size == .Sm ? f32(RADIUS) : RADIUS*1.5
    start := begin_appearance(c,track,.Switch,radius,!enabled)
    fill(c,track,on ? .Text : .Raised,radius)
    x := on ? width-thumb_width-SPACE/2 : SPACE/2
    thumb_radii := [?]f32{RADIUS*0.75,RADIUS,RADIUS*1.5}
    fill(c,{track.x+x,track.y+(height-thumb_height)/2,thumb_width,thumb_height},
        on ? .Base : .Switch_Thumb,thumb_radii[size])
    end_appearance(c,start)
    target(c,b,text,action,value,.Switch,on,enabled)
}

choice :: proc(c:^Canvas, b:Box, text:cstring, action:$A, value:i32, on:bool, radio:bool = false, scale:f32 = 1) {
    d := 16*scale
    mark := box(b.x,b.y+(b.h-d)/2,d,d)
    curve:Curve = radio ? .Round : .Squircle
    radius := radio ? d/2 : RADIUS*0.75*scale
    start := begin_appearance(c,mark,.Choice,radius,false,curve=curve)
    if on {
        fill(c,mark,.Text,radius,curve)
        if radio { fill(c,inset(mark,d/4),.Base,d/4,.Round) }
        else { symbol(c,mark,"checkmark",.Base,10*scale) }
    } else {
        stroke(c,mark,.Muted,radius,curve)
    }
    label(c,{b.x+d+9,b.y,b.w-d-9,b.h},text,.Detail)
    end_appearance(c,start)
    target(c,b,text,action,value,radio ? .Radio : .Check,on)
}

checkbox :: proc(c:^Canvas,b:Box,title,description:cstring,action:$A,value:i32,on:bool,
                 enabled:bool=true,scale:f32=1) {
    size := 16*scale
    radius := RADIUS*0.75*scale
    mark := box(b.x,b.y+13-size/2,size,size)
    start := begin_appearance(c,mark,.Choice,radius,!enabled)
    if on {
        fill(c,mark,enabled ? .Accent : .Disabled_Accent,radius)
        symbol(c,mark,"checkmark",enabled ? .On_Accent : .Disabled_On_Accent,10*scale)
    } else {
        fill(c,mark,.Secondary,radius)
        stroke(c,mark,.Outline,radius)
    }
    x := b.x+size+SPACE*2
    label(c,{x,b.y,b.w-(x-b.x),23},title,.Label,enabled ? .Text : .Muted)
    label(c,{x,b.y+23,b.w-(x-b.x),20},description,.Detail,.Muted)
    end_appearance(c,start)
    target(c,b,title,action,value,.Checkbox,on,enabled,radius)
}

slider :: proc(c:^Canvas, action:$A, b:Box, amount:i32, text:cstring) {
    push(c, {box={b.x+b.w-54,b.y-26,54,22},kind=.Percent,ink=.Muted,value=amount})
    track := box(b.x+7,b.y+b.h/2-2,b.w-14,4)
    fill(c,track,.Raised,2,.Round)
    track.w *= f32(amount)/100
    fill(c,track,.Text,2,.Round)
    knob := box(track.x+track.w-7,track.y-5,14,14)
    fill(c,knob,.Surface,RADIUS)
    stroke(c,knob,.Muted,RADIUS)
    target(c,b,text,action,amount,.Slider)
}

palette_names := [?]cstring{"Iris","Tide","Citrus","Ember","Orchid"}

palette :: proc(c:^Canvas, action:$A, b:Box, selected:i32) {
    for name,i in palette_names {
        cell := columns(b,i,len(palette_names),4)
        effect(c,center(cell,26,26),.Swatch,i32(i))
        if i32(i) == selected { stroke(c,center(cell,34,34),.Text,17,.Round) }
        target(c,cell,name,action,i32(i),.Radio,i32(i)==selected)
    }
}
