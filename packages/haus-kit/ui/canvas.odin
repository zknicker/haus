package ui

Box :: struct { x, y, w, h: f32 }
Kind :: enum i32 { Fill, Stroke, Text, Symbol, Shader, Target, Percent, Value, Disabled, Photo, Menu_Item, Modal, Readout, Card, Candidate, Initial_Text, Control_Frame, Reveal, Swatch, Color_Area, Hue, Disclosure_Body, Control_Appearance, Sticker, Scroll_Shadow, Composer, Composer_Reply, Composer_Files, Attachment_Mark, Split_Range }
Curve :: enum i32 { Squircle, Round }
Role :: enum i32 { Button, Check, Switch, Radio, Tab, Disclosure, Slider, Popup, Field, Editor, Search, Link, Row, Message, Progress, Date, Movable, Splitter, Grid_Cell, Color_Well, Status, Checkbox, Segment }
Effect :: enum i32 { Orb, Wave, Swatch, Grid, Pulse, Spinner, Thinking, Chat_Dots = 8, Text_Shimmer }
Style :: enum i32 { Body, Caption, Label, Title, Subtitle, Heading, Mono, Detail, Badge, Faded, Unread }
Align :: enum i32 { Left, Center, Right }

Command :: struct {
    box: Box,
    kind: Kind,
    ink: Ink,
    option: i32,
    value: i32,
    radius: f32,
    curve: Curve,
    text: cstring,
    role: Role,
    selected: i32,
    control_key: i32,
}

Canvas :: struct {
    output: []Command,
    count: int,
    measure: proc "c" (label:cstring, points:f32) -> f32,
    text_scale: f32,
}

push :: proc(c: ^Canvas, cmd: Command) {
    if c.count < len(c.output) { c.output[c.count] = cmd }
    c.count += 1
}

box :: proc(x,y,w,h:f32) -> Box { return {x,y,w,h} }

fill :: proc(c: ^Canvas, b: Box, ink: Ink, radius:f32 = 0, curve:Curve = .Squircle) {
    push(c, {b,.Fill,ink,0,0,radius,curve,nil,.Button,0,0})
}

stroke :: proc(c: ^Canvas, b: Box, ink: Ink = .Line, radius:f32 = BUTTON_RADIUS, curve:Curve = .Squircle) {
    push(c, {b,.Stroke,ink,0,0,radius,curve,nil,.Button,0,0})
}

label :: proc(c: ^Canvas, b: Box, value:cstring, style:Style = .Body, ink:Ink = .Text, align:Align = .Left) {
    push(c, {b,.Text,ink,i32(style),i32(align),0,.Squircle,value,.Button,0,0})
}

value :: proc(c: ^Canvas, b: Box, name:cstring, index:i32, style:Style = .Body, ink:Ink = .Text,
              align:Align = .Left) {
    push(c, {b,.Value,ink,i32(style),index,0,.Squircle,name,.Button,i32(align),0})
}

symbol :: proc(c: ^Canvas, b: Box, name:cstring, ink:Ink = .Text, size:f32 = 15) {
    push(c, {b,.Symbol,ink,0,0,size,.Squircle,name,.Button,0,0})
}

effect :: proc(c: ^Canvas, b: Box, kind: Effect, palette:i32 = 0, phase:i32 = 0, strength:f32 = 1) {
    push(c, {b,.Shader,.Base,i32(kind),palette*10+phase,strength,.Squircle,nil,.Button,0,0})
}

target :: proc(c:^Canvas, b:Box, name:cstring, action:$A, value:i32 = 0, role:Role = .Button,
               selected:bool = false, enabled:bool = true, radius:f32 = BUTTON_RADIUS, curve:Curve = .Squircle,
               key:i32 = 0) {
    push(c, {b,enabled ? .Target : .Disabled,.Base,i32(action),value,radius,curve,name,role,i32(selected),key})
}

// Keep the actions in keyboard and accessibility order while the pointer is elsewhere.
reveal :: proc(c:^Canvas, bounds:Box) -> int {
    start := c.count
    push(c,{box=bounds,kind=.Reveal})
    return start
}

end_reveal :: proc(c:^Canvas, start:int) {
    if start < len(c.output) { c.output[start].value = i32(c.count-start-1) }
}

// The next target owns the full outline and padding. Nested controls keep their own hits.
control_frame :: proc(c:^Canvas, b:Box, action:$A, radius:f32, curve:Curve = .Squircle) {
    push(c, {box=b,kind=.Control_Frame,option=i32(action),radius=radius,curve=curve})
}

// Items belong to the preceding target. Keyboard, secondary click and accessibility share the list.
menu_item :: proc(c:^Canvas, title:cstring, action:$A, value:i32 = 0, checked:bool = false, popup:bool = false, enabled:bool = true) {
    // Menu definitions use bit 0 for selection, bit 1 for disabled options and bits 2–3 for decorations.
    state := i32(checked) | (i32(!enabled)<<1)
    push(c, {kind=.Menu_Item,text=title,option=i32(action),value=value,selected=state,role=popup ? .Popup : .Button})
}

Menu_Decoration :: enum i32 { Header = 1, Separator }

menu_header :: proc(c:^Canvas, title:cstring) {
    push(c, {kind=.Menu_Item,text=title,selected=i32(Menu_Decoration.Header)<<2})
}

menu_separator :: proc(c:^Canvas) {
    push(c, {kind=.Menu_Item,text="",selected=i32(Menu_Decoration.Separator)<<2})
}

candidate :: proc(c:^Canvas, title:cstring, index:i32) {
    push(c, {kind=.Candidate,text=title,value=index})
}

photo :: proc(c:^Canvas, b:Box, name:cstring, radius:f32 = 6, index:i32 = 0) {
    push(c, {box=b,kind=.Photo,text=name,radius=radius,value=index})
}

card :: proc(c:^Canvas, b:Box, radius:f32 = RADIUS*3, ink:Ink = .Surface, curve:Curve = .Squircle) {
    push(c, {box=b,kind=.Card,ink=ink,radius=radius,curve=curve})
}

modal :: proc(c:^Canvas, b:Box, name:cstring) {
    push(c, {box=b,kind=.Modal,text=name})
}

progress :: proc(c:^Canvas, b:Box, name:cstring, amount:i32, ink:Ink = .Accent) {
    // HeroUI ProgressBar and Meter pair h-1/2/3 with rounded-xs/sm/md.
    radius := RADIUS*b.h/(4*SPACE)
    fill(c,b,.Raised,radius)
    fill(c,{b.x,b.y,b.w*f32(amount)/100,b.h},ink,radius)
    push(c, {box=b,kind=.Readout,text=name,value=amount,role=.Progress})
}

inset :: proc(b: Box, d:f32) -> Box { return {b.x+d,b.y+d,b.w-2*d,b.h-2*d} }

center :: proc(b: Box, w,h:f32, dy:f32 = 0) -> Box {
    return {b.x+(b.w-w)/2,b.y+(b.h-h)/2+dy,w,h}
}

columns :: proc(b: Box, index,count:int, gap:f32 = 10) -> Box {
    width := (b.w - f32(count-1)*gap)/f32(count)
    return {b.x+f32(index)*(width+gap),b.y,width,b.h}
}
