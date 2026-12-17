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

@(test)
reaction_picker_placement :: proc(t:^testing.T) {
    c := Canvas{}
    // HeroUI's 4-point offset and React Aria's 12-point viewport padding.
    rooms := [?]f32{365,366}
    for room in rooms {
        anchor := box(400,800-28-room,28,28)
        panel := reaction_picker(&c,box(0,0,800,800),anchor,0,Action.Trigger)
        expected := room==365 ? anchor.y-354 : anchor.y+32
        testing.expect(t,panel == box(148,expected,280,350))
    }
    panel := reaction_picker(&c,box(0,0,800,700),box(400,336,28,28),0,Action.Trigger)
    testing.expect(t,panel == box(148,368,280,320))
}
