package ui
import "core:testing"

@(test)
responsive :: proc(t:^testing.T) {
    for width in 1080..=1600 {
        r := regions(f32(width),800)
        testing.expect(t,r.preview.x+r.preview.w+20 == r.inspector.x)
        testing.expect(t,r.variants.x+r.variants.w == r.inspector.x+r.inspector.w)
        testing.expect(t,r.preview.y+r.preview.h+56 == r.variants.y)
    }
}

@(test)
disabled_button :: proc(t:^testing.T) {
    commands: [8]Command
    c := Canvas{output=commands[:]}
    b := box(6,10,120,36)
    button(&c,b,"Continue",disabled=true)
    for item in commands[:c.count] { testing.expect(t,item.kind != .Target) }
    c.count = 0
    button(&c,b,"Continue")
    action := commands[c.count-1]
    testing.expect(t,action.kind == .Target && action.box == b && action.option == i32(Action.Trigger))
}
