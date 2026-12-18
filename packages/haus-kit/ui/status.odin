package ui

Activity :: enum { Available, Working, Waiting, Failed }

activity_labels := [?]cstring{
    "Available", "Working", "Waiting", "Failed",
}

activity_inks := [Activity]Ink{
    .Available = .Success, .Working = .Accent, .Waiting = .Warning, .Failed = .Danger,
}

status :: proc(c:^Canvas, b:Box, activity:Activity, compact:bool = false) {
    dot := center(b,9,9)
    if !compact {
        dot.x = b.x
        label(c,{b.x+18,b.y,b.w-18,b.h},activity_labels[int(activity)],.Label,activity_inks[activity])
    }
    fill(c,dot,activity_inks[activity],5,.Round)
}

agent_row :: proc(c:^Canvas, b:Box, name, detail:cstring, activity:Activity, compact:bool, palette_id:i32) {
    effect(c,{b.x,b.y+(b.h-60)/2,60,60},.Orb,palette_id,i32(activity),0.72)
    label(c,{b.x+66,b.y+b.h/2-23,b.w-188,22},name,.Subtitle)
    label(c,{b.x+66,b.y+b.h/2+2,b.w-185,20},detail,.Body,.Muted)
    status(c,{b.x+b.w-102,b.y,102,b.h},activity,compact)
}
