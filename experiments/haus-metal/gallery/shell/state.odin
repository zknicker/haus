package shell
import "base:runtime"
import "gallery:catalog"

@(export)
gallery_event :: proc "c" (s:^catalog.State, action:catalog.Action, value:i32) {
    context = runtime.default_context()
    switch action {
    case .None, .Menu, .Native_Picker, .Edit, .Clear, .Search, .Date, .Tint, .Hue, .Saturation,
        .Due_Date, .Calendar_Month, .Calendar_Day, .Calendar_Clear:
    case .Color: s.panel = 1
    case .Copy: s.copied = 1
    case .Open, .Reset, .Variant, .Choose:
        page := action == .Open ? value : s.page
        if action == .Variant || action == .Choose {
            board := s.board
            catalog.board_cancel(&board)
            s^ = {page=page,light=s.light,paused=s.paused,reduce_motion=s.reduce_motion,type_size=s.type_size,variant=value,
                amount=s.amount,toggle=s.toggle,size=s.size,speed=s.speed,palette=s.palette,board=board}
        } else {
            s^ = {page=page,light=s.light,paused=s.paused,reduce_motion=s.reduce_motion,type_size=s.type_size,amount=68,toggle=1,size=1,speed=1,
                board=catalog.start_board()}
        }
        s.sorting = catalog.start_order()
        s.effort = 1
    case .Board_Card: s.selection, s.panel = value, 1
    case .Board_Handle, .Board_Lift: catalog.board_lift(&s.board,value)
    case .Board_Preview: catalog.board_preview(&s.board,catalog.Board_Lane(value))
    case .Board_Lane: catalog.board_drop(&s.board,catalog.Board_Lane(value))
    case .Board_Cancel: catalog.board_cancel(&s.board)
    case .Lift: s.sorting.lifted, s.sorting.before = value, s.sorting.rows
    case .Move: catalog.move(&s.sorting,value)
    case .Drop: s.sorting.lifted = -1
    case .Cancel: s.sorting.rows, s.sorting.lifted = s.sorting.before,-1
    case .Peek: s.selection,s.preview = s.selection == value ? 0 : value,0
    case .Preview: s.preview = value
    case .Split: s.split = value
    case .Theme: s.light = 1-s.light
    case .Pause: s.paused = 1-s.paused
    case .Type_Size: s.type_size = clamp(value,-1,2)
    case .Open_Tab:
        s.step |= 1<<u32(value)
        s.flags &~= 1<<u32(value)
        s.selection = value
    case .Close_Tab:
        s.flags |= 1<<u32(value)
        // Only closing the selected tab moves selection: to its next neighbor, else the previous one.
        if s.selection == value {
            open := catalog.open_tabs(s^)
            next, previous := i32(-1), i32(-1)
            for i in 0..<i32(4) {
                if open & (1<<u32(i)) == 0 { continue }
                if i > value && next < 0 { next = i }
                if i < value { previous = i }
            }
            if next >= 0 { s.selection = next } else if previous >= 0 { s.selection = previous }
        }
    case .Select: s.selection = value
    case .Save_Mode: s.selection, s.trigger = value, 0
    case .Open_Project: s.selection, s.panel = value, 0
    case .Repository:
        if s.selection != value { s.selection, s.order = value, 0 }
    case .React:
        catalog.toggle_reaction(s,value)
        s.panel = 0
    case .Flag: s.flags ~= value
    case .Panel: s.panel = value
    case .Answer, .Notice: s.notice, s.panel = value, 0
    case .Submit:
        s.sent += 1
        s.attached, s.reply, s.panel = 0,0,0
        if value != 0 { s.selection = value }
    case .Attach: s.attached = value
    case .Model:
        s.model = value
        if value == 0 && s.effort > 2 { s.effort = 1 }
    case .Project: s.project = value
    case .Device: s.device = value
    case .Effort: s.effort = value
    case .Reply: s.reply, s.panel = value, 0
    case .Order: s.order = value
    case .Remove:
        s.removed |= value
        s.panel = 0
    case .Step: s.step = max(0,s.step+value)
    case .Palette: s.palette = value
    case .Amount: s.amount = clamp(value,0,100)
    case .Toggle: s.toggle = 1-s.toggle
    case .Trigger: s.trigger = 1-s.trigger
    case .Size: s.size = value
    case .Speed: s.speed = value
    }
}
