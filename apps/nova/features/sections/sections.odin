package sections
import "kit:ui"

Route :: enum i32 { None = -1, Inbox, Work, Tasks, Drive, Activity }
View :: struct { route:Route, count, first, failed:i32 }

icons := [?]cstring{"tray", "checklist", "checkmark.circle", "folder", "waveform.path.ecg"}
FILTER_WIDTH :: f32(196)

draw :: proc(c:^ui.Canvas, area:ui.Box, s:^View, $Action:typeid) {
    width := min(f32(800),area.w-56)
    left := area.x+(area.w-width)/2
    top := area.y+28
    filtered := s.route == .Activity
    heading := filtered ? width-FILTER_WIDTH-12 : width
    ui.value(c,{left,top,heading,34},"section",i32(s.route),.Heading)
    if filtered {
        captain_filter(c,{left+width-FILTER_WIDTH,top+5,FILTER_WIDTH,ui.INLINE_HEIGHT},Action.Filter)
    }
    if s.failed != 0 {
        ui.label(c,{left,top+36,width,20},"Couldn’t refresh. Press ⌘R to retry.",.Caption,.Danger)
        if s.count < 0 { return }
    }
    if s.count < 1 {
        empty := [?]cstring{"Nothing needs you","No issues","No tasks","No files","No activity"}
        ui.symbol(c,ui.center(area,54,40,-21),icons[s.route],.Muted,26)
        ui.label(c,ui.center(area,width,32,19),s.count < 0 ? "Loading…" : empty[s.route],.Subtitle,.Muted,.Center)
        return
    }
    top += s.failed != 0 ? 70 : 52
    visible := max(i32((area.y+area.h-top-12)/60),1)
    s.first = clamp(s.first,0,max(s.count-visible,0))
    for i in s.first..<min(s.count,s.first+visible) {
        y := top+f32(i-s.first)*60
        if s.route != .Drive {
            ui.target(c,{left,y,width,60},"Open",Action.Section_Entry,i)
        }
        ui.fill(c,{left,y,width,1},.Line)
        ui.symbol(c,{left,y,24,60},icons[s.route],s.route == .Drive ? .Accent : .Muted,18)
        ui.value(c,{left+38,y+9,width-38,22},"entry",i,.Label)
        ui.value(c,{left+38,y+31,width-38,20},"detail",i,.Caption,.Muted)
    }
    if s.count > visible {
        track := area.y+area.h-top-12
        thumb := max(f32(22),track*f32(visible)/f32(s.count))
        y := top+(track-thumb)*f32(s.first)/f32(s.count-visible)
        ui.fill(c,{area.x+area.w-9,y,4,thumb},.Raised,2)
    }
}

// The host draws the closed popup; an AppKit popup button over this target owns the menu.
captain_filter :: proc(c:^ui.Canvas, b:ui.Box, action:$A) {
    appearance := ui.begin_appearance(c,b,.Ghost,0,false,interactive=false)
    mark := ui.box(b.x+ui.INLINE_EDGE,b.y,ui.INLINE_MARK,b.h)
    caret := ui.box(b.x+b.w-ui.INLINE_EDGE-ui.INLINE_CARET,b.y,ui.INLINE_CARET,b.h)
    name := ui.box(mark.x+mark.w+ui.INLINE_SPACE,b.y,b.w-ui.inline_width(0),b.h)
    ui.symbol(c,mark,"person.2",.Muted,13)
    ui.value(c,name,"filter",0,.Detail,.Muted)
    ui.symbol(c,caret,"chevron.up.chevron.down",.Muted,9)
    ui.end_appearance(c,appearance)
    ui.target(c,b,"Filter by Captain",action,0,.Popup,radius=ui.RADIUS*0.75)
}
