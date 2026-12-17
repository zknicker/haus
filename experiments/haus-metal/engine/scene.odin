package engine

import "base:runtime"
import "core:math"
import "ui"

Layout :: struct {
    first_chat, first_message: i32,
    chat_y, message_y: f32,
}

@(export)
haus_layout :: proc "c" (s: ^Workspace, l: ^Layout, time: f32, levels: [^]f32) {
    context = runtime.default_context()
    l.first_chat = i32(s.sidebar/CHAT_HEIGHT)
    l.first_message = i32(s.history/ROW_HEIGHT)
    l.chat_y = CHAT_TOP + f32(l.first_chat)*CHAT_HEIGHT - s.sidebar
    l.message_y = ROW_TOP + f32(l.first_message)*ROW_HEIGHT - s.history
    for i in 0..<50 {
        t := time*2 + f32(i)*0.42
        levels[i] = 0.5 + 0.25*math.sin(t) + 0.25*math.sin(t*2.13)
    }
}

@(export)
haus_scene :: proc "c" (s: ^Workspace, l: ^Layout, levels: [^]f32, out: [^]ui.Paint, capacity: i32) -> i32 {
    context = runtime.default_context()
    c := ui.Canvas{commands = out[:capacity]}
    ui.emit(&c, {0, 0, 240, 700, .Panel, .Directory, 0, .Window, 0})
    ui.label(&c, 24, 25, 190, .Brand)
    ui.label(&c, 24, 62, 190, .Directory)
    ui.label(&c, 24, 657, 200, .Status)
    c.clip = .Sidebar
    for i := l.first_chat; i < s.chats; i += 1 {
        y := l.chat_y + f32(i-l.first_chat)*CHAT_HEIGHT
        if y >= CHAT_BOTTOM { break }
        ui.chat_item(&c, y, i, i == s.selected)
    }
    c.clip = .Window
    ui.emit(&c, {240, 0, 840, ROW_TOP, .Aurora, .Heading, 0, .Window, f32(s.selected)})
    ui.label(&c, 274, 26, 630, .Heading, s.selected)
    ui.control(&c, 936, 24)
    ui.label(&c, 274, 651, 500, .Count)
    for i in 0..<50 {
        ui.emit(&c, {808+f32(i)*4.8, 667, 3, 1, .Meter, .Count, 0, .Window, levels[i]})
    }
    c.clip = .History
    if s.messages == 0 { ui.label(&c, 274, 222, 700, .Empty) }
    for i := l.first_message; i < s.messages; i += 1 {
        y := l.message_y + f32(i-l.first_message)*ROW_HEIGHT
        if y >= ROW_BOTTOM { break }
        ui.message(&c, y, i)
    }
    return i32(c.count)
}
