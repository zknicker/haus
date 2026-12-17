package catalog
import "kit:ui"

Action :: enum i32 {
    None, Open, Theme, Pause, Reset, Variant, Palette, Amount, Toggle, Trigger, Size, Speed, Choose,
    Select, Flag, Panel, Notice, Menu, Edit, Clear, Submit, Attach, Copy, Model, Project, Device,
    Type_Size, Search, Date, Reply, Order, Remove, Step, Effort, Lift, Move, Drop, Cancel, Split, React, Color, Tint, Peek, Preview, Answer, Close_Tab, Open_Tab, Saturation, Hue,
}
Input :: enum i32 { Field, Notes, Message, Prompt, Search, Command, Answer, Code, One_Time_Code, Hex }
Copy :: enum i32 { Target, Snippet, Sent, Link, Color, Name, Draft, Markdown, History, Message }

State :: struct {
    page, light, paused, variant, palette, amount, toggle, trigger, size, speed, type_size: i32,
    selection, flags, panel, notice, model, project, device, effort, reply, order, removed, step: i32,
    // Projection from AppKit. Editable strings stay in the Mac host.
    typed, lines, attached, sent, matches, split: i32,
    sorting: Order,
    reactions: u64,
    preview, copied, receipt_height, has_context: i32,
    anchor_x, anchor_y: f32,
    color: ui.Color,
}

Example :: struct {
    title, icon, summary: cstring,
    group: Group,
    draw: proc(c: ^ui.Canvas, r: Regions, s: State),
}
Group :: enum { Chat, Workspace, Controls, Content, Feedback, Foundations, Agents }

flag :: proc(s:State, bit:i32) -> bool { return (s.flags & bit) != 0 }

group_names := [?]cstring{"Conversation","Workspace","Controls","Content","Feedback","Foundations","Motion"}
