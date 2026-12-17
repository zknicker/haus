package ui

Box :: struct { x, y, w, h: f32 }
Ink :: enum i32 { Base, Rail, Surface, Raised, Line, Text, Muted, Accent, Soft, On_Accent, Success, Danger, Warning, Focus }
Kind :: enum i32 { Fill, Stroke, Text, Symbol, Shader, Target, Percent, Value }
Effect :: enum i32 { Orb, Wave, Swatch, Grid, Pulse }
Style :: enum i32 { Body, Caption, Label, Title, Subtitle, Heading, Mono }
Align :: enum i32 { Left, Center, Right }

Command :: struct {
    box: Box,
    kind: Kind,
    ink: Ink,
    option: i32,
    value: i32,
    radius: f32,
    text: cstring,
}

Canvas :: struct {
    output: []Command,
    count: int,
}

push :: proc(c: ^Canvas, cmd: Command) {
    if c.count < len(c.output) { c.output[c.count] = cmd }
    c.count += 1
}

box :: proc(x,y,w,h:f32) -> Box { return {x,y,w,h} }

fill :: proc(c: ^Canvas, b: Box, ink: Ink, radius:f32 = 0) {
    push(c, {b,.Fill,ink,0,0,radius,nil})
}

stroke :: proc(c: ^Canvas, b: Box, ink: Ink = .Line, radius:f32 = 12) {
    push(c, {b,.Stroke,ink,0,0,radius,nil})
}

label :: proc(c: ^Canvas, b: Box, value:cstring, style:Style = .Body, ink:Ink = .Text, align:Align = .Left) {
    push(c, {b,.Text,ink,i32(style),i32(align),0,value})
}

value :: proc(c: ^Canvas, b: Box, name:cstring, index:i32, style:Style = .Body, ink:Ink = .Text) {
    push(c, {b,.Value,ink,i32(style),index,0,name})
}

symbol :: proc(c: ^Canvas, b: Box, name:cstring, ink:Ink = .Text, size:f32 = 15) {
    push(c, {b,.Symbol,ink,0,0,size,name})
}

effect :: proc(c: ^Canvas, b: Box, kind: Effect, palette:i32 = 0, phase:i32 = 0, strength:f32 = 1) {
    push(c, {b,.Shader,.Base,i32(kind),palette*10+phase,strength,nil})
}

target :: proc(c: ^Canvas, b:Box, name:cstring, action:$A, value:i32 = 0) {
    push(c, {b,.Target,.Base,i32(action),value,0,name})
}

inset :: proc(b: Box, d:f32) -> Box { return {b.x+d,b.y+d,b.w-2*d,b.h-2*d} }

center :: proc(b: Box, w,h:f32, dy:f32 = 0) -> Box {
    return {b.x+(b.w-w)/2,b.y+(b.h-h)/2+dy,w,h}
}

columns :: proc(b: Box, index,count:int, gap:f32 = 10) -> Box {
    width := (b.w - f32(count-1)*gap)/f32(count)
    return {b.x+f32(index)*(width+gap),b.y,width,b.h}
}
