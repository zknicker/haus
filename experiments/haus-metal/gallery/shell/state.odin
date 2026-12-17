package shell
import "base:runtime"
import "gallery:catalog"

@(export)
gallery_event :: proc "c" (s:^catalog.State, action:catalog.Action, value:i32) {
    context = runtime.default_context()
    switch action {
    case .None, .Menu, .Edit, .Clear, .Search, .Date, .Tint, .Hue, .Saturation:
    case .Color: s.panel = 1
    case .Copy: s.copied = 1
    case .Open, .Reset, .Variant, .Choose:
        page := action == .Open ? value : s.page
        if action == .Variant || action == .Choose {
            s^ = {page=page,light=s.light,paused=s.paused,type_size=s.type_size,variant=value,
                amount=s.amount,toggle=s.toggle,size=s.size,speed=s.speed,palette=s.palette}
        } else {
            s^ = {page=page,light=s.light,paused=s.paused,type_size=s.type_size,amount=68,toggle=1,size=1,speed=1}
        }
        s.sorting = catalog.start_order()
    case .Lift: s.sorting.lifted, s.sorting.before = value, s.sorting.rows
    case .Move: catalog.move(&s.sorting,value)
    case .Drop: s.sorting.lifted = -1
    case .Cancel: s.sorting.rows, s.sorting.lifted = s.sorting.before,-1
    case .Peek: s.selection = s.selection == value ? 0 : value
    case .Preview: s.preview = value
    case .Split: s.split = value
    case .Theme: s.light = 1-s.light
    case .Pause: s.paused = 1-s.paused
    case .Type_Size: s.type_size = clamp(value,-1,2)
    case .Open_Tab:
        if value==3 { s.step = 1 }
        s.flags &~= 1<<u32(value)
        s.selection = value
    case .Close_Tab: s.flags |= 1<<u32(value)
    case .Select: s.selection = value
    case .React:
        s.reactions ~= 1<<u32(value)
        s.panel = 0
    case .Flag: s.flags ~= value
    case .Panel: s.panel = value
    case .Answer, .Notice: s.notice, s.panel = value, 0
    case .Submit:
        s.sent += 1
        s.attached, s.reply, s.panel = 0,0,0
        if value != 0 { s.selection = value }
    case .Attach: s.attached = value
    case .Model: s.model = value
    case .Project: s.project = value
    case .Device: s.device = value
    case .Effort: s.effort = value
    case .Reply: s.reply, s.panel = value, 0
    case .Order: s.order = value
    case .Remove: s.removed |= value
    case .Step: s.step = max(0,s.step+value)
    case .Palette: s.palette = value
    case .Amount: s.amount = clamp(value,0,100)
    case .Toggle: s.toggle = 1-s.toggle
    case .Trigger: s.trigger = 1-s.trigger
    case .Size: s.size = value
    case .Speed: s.speed = value
    }
}
