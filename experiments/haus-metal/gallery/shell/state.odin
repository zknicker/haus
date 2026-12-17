package shell
import "base:runtime"
import "gallery:catalog"

@(export)
gallery_event :: proc "c" (s:^catalog.State, action:catalog.Action, value:i32) {
    context = runtime.default_context()
    switch action {
    case .None:
    case .Open, .Reset:
        page := action == .Open ? value : s.page
        s^ = {page=page,light=s.light,paused=s.paused,amount=68,toggle=1,size=1,speed=1}
    case .Theme: s.light = 1-s.light
    case .Pause: s.paused = 1-s.paused
    case .Variant, .Choose: s.variant, s.trigger = value, 0
    case .Palette: s.palette = value
    case .Amount: s.amount = clamp(value,0,100)
    case .Toggle: s.toggle = 1-s.toggle
    case .Trigger: s.trigger = 1-s.trigger
    case .Size: s.size = value
    case .Speed: s.speed = value
    }
}
