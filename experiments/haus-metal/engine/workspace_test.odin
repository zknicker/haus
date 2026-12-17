package engine

import "core:testing"
import "ui"

@(test)
scroll_and_switch :: proc(t: ^testing.T) {
    s := Workspace{}
    update(&s, Snapshot{50, 100_000})
    update(&s, Scroll{500, 1e7})
    testing.expect_value(t, s.history, f32(7_199_568))
    update(&s, Scroll{10, 1e7})
    update(&s, Click{50, 630})
    testing.expect_value(t, s.selected, i32(49))
    testing.expect_value(t, s.history, f32(0))
    testing.expect_value(t, s.messages, i32(0))
    update(&s, Snapshot{1, 0})
    testing.expect_value(t, s.selected, i32(0))
    testing.expect_value(t, s.sidebar, f32(0))
}

@(test)
visible_history :: proc(t: ^testing.T) {
    s := Workspace{chats = 50, messages = 100_000}
    l: Layout
    levels: [50]f32
    commands: [160]ui.Paint
    for offset in ([4]f32{0, 23.5, 1e6, 1e7}) {
        update(&s, Scroll{500, offset})
        haus_layout(&s, &l, 0, &levels[0])
        count := haus_scene(&s, &l, &levels[0], &commands[0], len(commands))
        testing.expect(t, count < len(commands))
        rows := 0
        for cmd in commands[:count] {
            if cmd.role == .Body {
                testing.expect(t, cmd.index == l.first_message+i32(rows) && cmd.index < s.messages)
                rows += 1
            }
        }
        testing.expect(t, rows == 6 || rows == 7)
    }
    testing.expect_value(t, l.first_message, i32(99_994))
}

@(test)
pause_keeps_selection :: proc(t: ^testing.T) {
    s := Workspace{selected = 3, chats = 10, messages = 50}
    update(&s, Click{970, 40})
    testing.expect_value(t, s.paused, i32(1))
    update(&s, Scroll{500, 72})
    testing.expect_value(t, s.history, f32(72))
    update(&s, Click{970, 40})
    testing.expect_value(t, s.paused, i32(0))
    testing.expect_value(t, s.selected, i32(3))
}
