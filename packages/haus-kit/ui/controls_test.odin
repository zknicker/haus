package ui
import "core:testing"

Action :: enum i32 { Trigger }

@(test)
disabled_button :: proc(t:^testing.T) {
    commands: [8]Command
    c := Canvas{output=commands[:]}
    b := box(6,10,120,36)
    button(&c,Action.Trigger,b,"Continue",disabled=true)
    for item in commands[:c.count] { testing.expect(t,item.kind != .Target) }
    c.count = 0
    button(&c,Action.Trigger,b,"Continue")
    action := commands[c.count-1]
    testing.expect(t,action.kind == .Target && action.box == b && action.option == i32(Action.Trigger))
}
