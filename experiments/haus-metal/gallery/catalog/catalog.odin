package catalog
import "kit:ui"

Action :: enum i32 {
    None, Open, Theme, Pause, Reset, Variant, Palette, Amount, Toggle, Trigger, Size, Speed, Choose,
    Select, Flag, Panel, Notice, Menu, Edit, Clear, Submit, Attach, Copy, Model, Project, Device,
    Type_Size, Search, Date, Reply, Order, Remove, Step, Effort, Lift, Move, Drop, Cancel, Split, React, Color, Tint, Peek, Preview, Answer, Close_Tab, Open_Tab, Saturation, Hue,
    Board_Card, Board_Handle, Board_Lift, Board_Preview, Board_Lane, Board_Cancel,
    Due_Date, Calendar_Month, Calendar_Day, Calendar_Clear, Repository, Open_Project, Native_Picker,
    Save_Mode,
}
Input :: enum i32 { Field, Notes, Message, Prompt, Search, Command, Answer, Code, One_Time_Code, Hex }
Copy :: enum i32 { Target, Snippet, Sent, Link, Color, Name, Draft, Markdown, History, Message, Issue_Code, Issue_Link }

State :: struct {
    page, light, paused, variant, palette, amount, toggle, trigger, size, speed, type_size: i32,
    selection, flags, panel, notice, model, project, device, effort, reply, order, removed, step: i32,
    // Projection from AppKit. Editable strings stay in the Mac host.
    typed, editor_height, attached, sent, matches, split: i32,
    sorting: Order,
    reactions: u64,
    reaction_order: [64]i32,
    preview, copied, receipt_height, has_context: i32,
    anchor_x, anchor_y: f32,
    color: ui.Color,
    board: Board,
    due_calendar: ui.Calendar_View,
    reduce_motion: i32,
}

Example :: struct {
    title, icon, summary: cstring,
    group: Group,
    draw: proc(c: ^ui.Canvas, r: Regions, s: State),
}
Group :: enum { Chat, Shell, Navigation, Workspace, Controls, Content, Feedback, Foundations, Agents }

flag :: proc(s:State, bit:i32) -> bool { return (s.flags & bit) != 0 }

open_tabs :: proc(s:State) -> int {
    available := (s.variant==0 ? 1 : 7) | int(s.step)
    return available &~ int(s.flags)
}

group_names := [?]cstring{"Conversation","Workbench","Navigation","Workspace","Controls","Content","Feedback","Foundations","Motion"}

layer :: proc(group:Group) -> cstring {
    switch group {
    case .Foundations, .Agents: return "Foundations"
    case .Controls: return "Primitives"
    case .Chat, .Content, .Workspace: return "Composites"
    case .Shell, .Navigation: return "App shell"
    case .Feedback: return "Interaction"
    }
    unreachable()
}
