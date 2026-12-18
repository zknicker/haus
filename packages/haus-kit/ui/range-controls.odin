package ui

// A model Slider has its output above the track; a CellSlider carries it inside.
settings_slider :: proc(c:^Canvas,b:Box,title:cstring,action:$A,position,steps:i32,
                        output:cstring=nil,enabled:bool=true) {
    cell := output == nil
    track := b
    ink := enabled ? Ink.Text : Ink.Muted
    if !cell {
        label(c,{b.x,b.y,b.w-124,24},title,.Label,ink)
        label(c,{b.x+b.w-120,b.y,120,24},output,.Label,ink,.Right)
        track.y += 30
        track.h = 20
    }
    radius := cell ? f32(RADIUS*1.5) : RADIUS*0.75
    slider_track(c,track,position,cell,enabled,radius)
    if cell {
        padding :: SPACE*3
        label(c,{track.x+padding,track.y,track.w-80,track.h},title,.Label,ink)
        push(c,{box={track.x+track.w-66-padding,track.y,66,track.h},kind=.Percent,ink=.Muted,option=i32(Style.Detail),value=position})
    }
    push(c,{box=track,kind=.Control_Frame,option=i32(action),value=steps,text=output,role=.Slider})
    target(c,track,title,action,position,.Slider,enabled=enabled,radius=radius)
}

slider_track :: proc(c:^Canvas,b:Box,position:i32,cell,enabled:bool,radius:f32) {
    center_x := b.x+7+(b.w-14)*f32(position)/100
    fill(c,b,cell ? .Surface : .Raised,radius)
    ink := cell ? Ink.Raised : enabled ? Ink.Accent : Ink.Disabled_Accent
    width := position == 100 ? b.w : center_x-b.x
    fill(c,{b.x,b.y,width,b.h},ink,radius)
    if cell {
        stroke(c,inset(b,0.5),.Line,radius-0.5)
        if enabled {
            reveal_marker := reveal(c,b)
            fill(c,{center_x-1,b.y+b.h/2-8,2,16},.Muted,1)
            end_reveal(c,reveal_marker)
        }
    } else {
        fill(c,{center_x-7,b.y+3,14,b.h-6},enabled ? .On_Accent : .Muted,max(0,radius-SPACE*0.5))
    }
}
