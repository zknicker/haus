package ui

Color :: struct {
    rgb: i32,
    hue, saturation, brightness: f32,
}

swatch :: proc(c:^Canvas,b:Box,rgb:i32,radius:f32) {
    push(c,{box=b,kind=.Swatch,value=rgb,radius=radius})
}

swatch_option :: proc(c:^Canvas,b:Box,name:cstring,rgb:i32,action:$A,selected:bool) {
    radius :: RADIUS
    if selected {
        swatch(c,b,rgb,radius)
        fill(c,inset(b,2),.Surface,radius-2)
    }
    inset_by:f32 = selected ? 4.3 : 2
    swatch(c,inset(b,inset_by),rgb,selected ? RADIUS*0.75 : radius)
    target(c,b,name,action,rgb,.Radio,selected,radius=radius)
}

color_picker :: proc(c:^Canvas,area,track:Box,color:Color,saturation,hue:$A) {
    push(c,{box=area,kind=.Color_Area,value=i32(color.hue*360),radius=BUTTON_RADIUS})
    push(c,{box=track,kind=.Hue,radius=BUTTON_RADIUS})
    color_thumb(c,area.x+area.w*color.saturation,area.y+area.h*(1-color.brightness),color.rgb)
    color_thumb(c,track.x+track.w*color.hue,track.y+track.h/2,color.rgb)
    target(c,area,"Saturation and brightness",saturation,i32(color.saturation*100+0.5),.Slider,radius=BUTTON_RADIUS)
    target(c,track,"Hue",hue,i32(color.hue*360+0.5),.Slider,radius=BUTTON_RADIUS)
}

color_thumb :: proc(c:^Canvas,x,y:f32,rgb:i32) {
    b := box(x-8,y-8,16,16)
    radius :: RADIUS*1.5
    fill(c,b,.On_Accent,radius)
    stroke(c,b,.Outline,radius)
    swatch(c,inset(b,3),rgb,radius-3)
}
