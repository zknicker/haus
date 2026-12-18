package shell
import "kit:ui"
import "gallery:catalog"
import "base:runtime"
import "registry:examples"

@(export)
gallery_scene :: proc "c" (s:^catalog.State, w,h:f32, rows:[^]i32, count,first:i32, commands:[^]ui.Command, capacity:i32, measure:proc "c" (label:cstring, points:f32) -> f32) -> i32 {
    context = runtime.default_context()
    c := ui.Canvas{output=commands[:capacity],measure=measure,text_scale=f32(13+s.type_size)/13}
    r := catalog.regions(w,h)
    page := examples.all()[s.page]
    ui.fill(&c,{0,0,w,h},.Base)
    sidebar(&c,s,r.rail,rows[:count],first)
    x := r.preview.x
    ui.fill(&c,{r.bar.x,49,r.bar.w,1},.Line)
    ui.label(&c,{x,0,140,50},"Component gallery",.Label,.Muted)
    ui.symbol(&c,{x+141,0,20,50},"chevron.right",.Muted,10)
    ui.label(&c,{x+169,0,202,50},page.title,.Label)
    tool(&c,w-204,"textformat.size","Text size",.Menu,.Popup)
    sizes := [?]cstring{"Small","Default","Large","Larger"}
    for name,i in sizes { ui.menu_item(&c,name,catalog.Action.Type_Size,i32(i)-1,s.type_size == i32(i)-1) }
    tool(&c,w-160,s.paused != 0 ? "play.fill" : "pause.fill",s.paused != 0 ? "Play" : "Pause",.Pause)
    tool(&c,w-116,"arrow.counterclockwise","Reset",.Reset)
    tool(&c,w-72,s.light != 0 ? "moon" : "sun.max","Change theme",.Theme)
    if h >= 800 { ui.label(&c,{x,64,w-x-40,32},page.title,.Title) }
    ui.label(&c,{x,r.preview.y-40,w-x-40,24},page.summary,.Body,.Muted)
    if page.group == .Shell {
        r.preview.w = r.inspector.x+r.inspector.w-x
        ui.card(&c,r.preview,ui.SHELL_RADIUS,.Workspace,.Round)
    } else {
        ui.card(&c,r.preview,ink=page.group == .Chat || page.group == .Workspace || page.group == .Navigation ? .Workspace : .Surface)
        ui.card(&c,r.inspector)
    }
    if h >= 800 { ui.label(&c,{x,r.variants.y-42,270,28},"Variants",.Subtitle) }
    page.draw(&c,r,s^)
    return i32(c.count)
}

tool :: proc(c:^ui.Canvas,x:f32,icon,name:cstring, action:catalog.Action, role:ui.Role = .Button) {
    ui.icon_button(c,{x,7,36,36},name,icon,action,value=-1,role=role)
}
