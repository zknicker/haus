package engine

import "base:runtime"

Workspace :: struct {
    selected, chats, messages, paused: i32,
    sidebar, history: f32,
}

Scroll :: struct { x, delta: f32 }
Click :: struct { x, y: f32 }
Snapshot :: struct { chats, messages: i32 }
Event :: union { Scroll, Click, Snapshot }

CHAT_HEIGHT :: 46
CHAT_TOP :: 98
CHAT_BOTTOM :: 650
ROW_HEIGHT :: 72
ROW_TOP :: 202
ROW_BOTTOM :: 634

update :: proc(s: ^Workspace, event: Event) {
    switch e in event {
    case Scroll:
        if e.x < 240 {
            s.sidebar += e.delta
        } else {
            s.history += e.delta
        }
    case Click:
        if e.x >= 936 && e.x < 1048 && e.y >= 24 && e.y < 58 {
            s.paused = 1 - s.paused
        }
        if e.x >= 12 && e.x < 228 && e.y >= CHAT_TOP && e.y < CHAT_BOTTOM {
            index := i32((s.sidebar+e.y-CHAT_TOP)/CHAT_HEIGHT)
            if index < s.chats && index != s.selected {
                s.selected, s.history, s.messages = index, 0, 0
            }
        }
    case Snapshot:
        s.chats, s.messages = e.chats, e.messages
        s.selected = min(s.selected, max(0, s.chats-1))
    }
    s.sidebar = clamp(s.sidebar, 0, max(0, f32(s.chats)*CHAT_HEIGHT-(CHAT_BOTTOM-CHAT_TOP)))
    s.history = clamp(s.history, 0, max(0, f32(s.messages)*ROW_HEIGHT-(ROW_BOTTOM-ROW_TOP)))
}

@(export)
haus_scroll :: proc "c" (s: ^Workspace, x, delta: f32) {
    context = runtime.default_context()
    update(s, Scroll{x, delta})
}

@(export)
haus_replace :: proc "c" (s: ^Workspace, chats, messages: i32) {
    context = runtime.default_context()
    update(s, Snapshot{chats, messages})
}

@(export)
haus_click :: proc "c" (s: ^Workspace, x, y: f32) {
    context = runtime.default_context()
    update(s, Click{x, y})
}
