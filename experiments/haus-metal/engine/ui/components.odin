package ui

Kind :: enum i32 { Panel, Text, Aurora, Avatar, Meter }
Role :: enum i32 { Brand, Directory, Chat, Heading, Status, Control, Author, Body, Count, Empty }
Clip :: enum i32 { Window, Sidebar, History }

Paint :: struct {
    x, y, width, height: f32,
    kind: Kind,
    role: Role,
    index: i32,
    clip: Clip,
    phase: f32,
}

Canvas :: struct {
    commands: []Paint,
    count: int,
    clip: Clip,
}

emit :: proc(c: ^Canvas, p: Paint) {
    if c.count < len(c.commands) {
        c.commands[c.count] = p
        c.commands[c.count].clip = c.clip
    }
    c.count += 1
}

label :: proc(c: ^Canvas, x, y, width: f32, role: Role, index: i32 = 0) {
    emit(c, {x, y, width, 32, .Text, role, index, c.clip, 0})
}

chat_item :: proc(c: ^Canvas, y: f32, index: i32, selected: bool) {
    if selected {
        emit(c, {12, y+2, 216, 42, .Panel, .Chat, index, c.clip, 0})
    }
    emit(c, {24, y+10, 26, 26, .Avatar, .Chat, index, c.clip, f32(index)})
    label(c, 62, y+7, 154, .Chat, index)
}

message :: proc(c: ^Canvas, y: f32, index: i32) {
    emit(c, {274, y+15, 33, 33, .Avatar, .Author, index, c.clip, f32(index%50)})
    label(c, 322, y+5, 700, .Author, index)
    label(c, 322, y+29, 710, .Body, index)
}

control :: proc(c: ^Canvas, x, y: f32) {
    emit(c, {x, y, 112, 34, .Panel, .Control, 0, c.clip, 0})
    label(c, x+14, y+1, 94, .Control)
}
