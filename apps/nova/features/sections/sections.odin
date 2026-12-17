package sections
import "kit:ui"

Route :: enum i32 { None = -1, Inbox, Work, Tasks, Drive, Activity }
View :: struct { route:Route, count, first, failed:i32 }

icons := [?]cstring{"tray", "checklist", "checkmark.circle", "folder", "waveform.path.ecg"}

draw :: proc(c:^ui.Canvas, area:ui.Box, s:^View) {
    width := min(f32(800),area.w-56)
    left := area.x+(area.w-width)/2
    top := area.y+28
    ui.value(c,{left,top,width,34},"section",i32(s.route),.Heading)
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
