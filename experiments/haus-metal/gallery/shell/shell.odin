package shell
import "kit:ui"
import "gallery:catalog"
import "base:runtime"
import "registry:examples"

@(export)
gallery_scene :: proc "c" (s:^catalog.State, w,h:f32, commands:[^]ui.Command, capacity:i32) -> i32 {
    context = runtime.default_context()
    c := ui.Canvas{output=commands[:capacity]}
    r := catalog.regions(w,h)
    list := examples.all()
    page := list[s.page]
    ui.fill(&c,{0,0,w,h},.Base)
    ui.fill(&c,r.rail,.Rail)
    ui.fill(&c,{r.rail.w-1,0,1,h},.Line)
    ui.symbol(&c,{22,16,26,28},"house.fill",.Text,21)
    ui.label(&c,{57,14,135,32},"Haus",.Heading)
    group_names := [?]cstring{"Agents","Controls","Foundations"}
    spacing := min(f32(42),(h-312)/f32(len(list)))
    y:f32 = 82
    for group,idx in group_names {
        ui.label(&c,{24,y,165,20},group,.Caption,.Muted)
        y += 28
        for item,i in list {
            if int(item.group) != idx { continue }
            b := ui.box(12,y,184,spacing-4)
            active := i32(i) == s.page
            if active { ui.fill(&c,b,.Soft,9) }
            ui.symbol(&c,{23,y,22,spacing-4},item.icon,active ? .Accent : .Muted)
            ui.label(&c,{55,y,132,spacing-4},item.title,.Label,active ? .Accent : .Text)
            ui.target(&c,b,item.title,catalog.Action.Open,i32(i))
            y += spacing
        }
        y += 20
    }
    ui.symbol(&c,{22,h-53,22,30},"command",.Muted,13)
    ui.label(&c,{49,h-53,150,30},"1–0   Jump to page",.Caption,.Muted)
    x := r.preview.x
    ui.fill(&c,{r.bar.x,59,r.bar.w,1},.Line)
    ui.label(&c,{x,0,128,60},"Component gallery",.Label,.Muted)
    ui.symbol(&c,{x+125,0,20,60},"chevron.right",.Muted,10)
    ui.label(&c,{x+158,0,190,60},page.title,.Label)
    tool(&c,w-160,s.paused != 0 ? "play.fill" : "pause.fill",s.paused != 0 ? "Play" : "Pause",.Pause)
    tool(&c,w-114,"arrow.counterclockwise","Reset",.Reset)
    tool(&c,w-68,s.light != 0 ? "moon" : "sun.max","Change theme",.Theme)
    ui.label(&c,{x,81,w-x-40,38},page.title,.Title)
    ui.label(&c,{x,119,w-x-40,22},page.summary,.Body,.Muted)
    ui.fill(&c,r.preview,.Surface,16)
    ui.stroke(&c,r.preview,.Line,16)
    ui.fill(&c,r.inspector,.Surface,16)
    ui.stroke(&c,r.inspector,.Line,16)
    ui.label(&c,{x,r.variants.y-42,270,28},"Variants",.Subtitle)
    page.draw(&c,r,s^)
    return i32(c.count)
}

tool :: proc(c:^ui.Canvas,x:f32,icon,name:cstring, action:catalog.Action) {
    b := ui.box(x,12,36,36)
    ui.symbol(c,b,icon,.Text,15)
    ui.target(c,b,name,action)
}
