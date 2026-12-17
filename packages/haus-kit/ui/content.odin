package ui

Tone :: enum { Neutral, Accent, Success, Warning, Danger }
tone_fills := [Tone]Ink{.Neutral=.Raised, .Accent=.Soft, .Success=.Success_Wash, .Warning=.Warning_Wash, .Danger=.Danger_Wash}
tone_text := [Tone]Ink{.Neutral=.Text, .Accent=.Accent_Text, .Success=.Success_Text, .Warning=.Warning_Text, .Danger=.Danger_Text}

chip :: proc(c:^Canvas, b:Box, text:cstring, tone:Tone = .Neutral, icon:cstring = nil) {
    fill(c,b,tone_fills[tone],RADIUS*2)
    if icon != nil {
        symbol(c,{b.x+6,b.y,16,b.h},icon,tone_text[tone],11)
        label(c,{b.x+25,b.y,b.w-28,b.h},text,.Caption,tone_text[tone])
    } else { label(c,b,text,.Caption,tone_text[tone],.Center) }
}

badge :: proc(c:^Canvas, b:Box, count:i32, name:cstring = "count") {
    fill(c,b,.Accent,b.h/2,.Round)
    if name != nil { push(c,{box=b,kind=.Value,ink=.On_Accent,option=i32(Style.Badge),value=count,text=name,selected=1}) }
}

identity_radius :: proc(size:f32) -> f32 { return RADIUS*size/16 }

identity :: proc(c:^Canvas, b:Box, icon:cstring, tone:Tone = .Neutral) {
    fill(c,b,tone_fills[tone],identity_radius(b.h))
    symbol(c,b,icon,tone_text[tone],b.h*0.51)
}

item :: proc(c:^Canvas, b:Box, title,detail:cstring, icon:cstring = nil, tone:Tone = .Neutral, trailing:f32 = 0) {
    x := b.x
    if icon != nil {
        identity(c,{b.x,b.y+(b.h-34)/2,34,34},icon,tone)
        x += 46
    }
    right := b.x+b.w-trailing
    label(c,{x,b.y+b.h/2-21,right-x,20},title,.Label)
    label(c,{x,b.y+b.h/2+1,right-x,19},detail,.Detail,.Muted)
}

separator :: proc(c:^Canvas, b:Box, offset:f32) {
    fill(c,{b.x,b.y+offset,b.w,0.5},.Outline)
}

list_row :: proc(c:^Canvas, b:Box, name,icon:cstring, action:$A, index:i32, selected:bool,
                 trailing:f32 = 0, tone:Tone = .Neutral) {
    if selected { fill(c,b,.Raised,BUTTON_RADIUS) }
    if icon != nil { symbol(c,{b.x+10,b.y,20,b.h},icon,tone_text[tone],14) }
    offset:f32 = icon != nil ? 39 : 12
    label(c,{b.x+offset,b.y,b.w-offset-trailing-8,b.h},name,selected ? .Label : .Detail)
    target(c,b,name,action,index,.Row,selected,radius=BUTTON_RADIUS)
}

disclosure :: proc(c:^Canvas, b:Box, title:cstring, action:$A, value:i32, expanded:bool) {
    symbol(c,{b.x,b.y,18,b.h},expanded ? "chevron.down" : "chevron.right",.Muted,11)
    label(c,{b.x+26,b.y,b.w-26,b.h},title,.Label)
    target(c,b,title,action,value,.Disclosure,expanded)
}

// Describes the content height in both states. The host clips it while the disclosure moves.
disclosure_body :: proc(c:^Canvas, b:Box, action:$A, value:i32, following:f32 = 0) {
    push(c, {box=b,kind=.Disclosure_Body,option=i32(action),value=value,radius=following})
}

key :: proc(c:^Canvas, b:Box, name:cstring) {
    fill(c,b,.Raised,RADIUS)
    label(c,b,name,.Caption,.Muted,.Center)
}

empty :: proc(c:^Canvas,b:Box,icon,title,detail:cstring,tone:Tone = .Neutral) {
    identity(c,center(b,44,44,-36),icon,tone)
    label(c,center(b,b.w,26,12),title,.Subtitle,.Text,.Center)
    label(c,center(b,b.w,24,39),detail,.Detail,.Muted,.Center)
}

banner :: proc(c:^Canvas,b:Box,title,detail,icon:cstring,tone:Tone) {
    fill(c,b,tone_fills[tone],RADIUS*3)
    symbol(c,{b.x+12,b.y,26,b.h},icon,tone_text[tone],16)
    item(c,{b.x+48,b.y,b.w-62,b.h},title,detail)
}
