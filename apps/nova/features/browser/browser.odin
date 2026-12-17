package browser
import "kit:ui"

View :: struct { loading, failed: i32 }

draw :: proc(c:^ui.Canvas, b:ui.Box, s:View, $Action:typeid) {
    toolbar := ui.box(b.x,b.y,b.w,40)
    ui.fill(c,toolbar,.Surface)
    reload := ui.box(b.x+8,b.y+4,32,32)
    ui.symbol(c,reload,s.loading != 0 ? "xmark" : "arrow.clockwise",.Muted,13)
    ui.target(c,reload,s.loading != 0 ? "Stop loading" : "Reload page",Action.Reload_Page)
    ui.value(c,{b.x+44,b.y,b.w-60,40},"address",0,.Label,.Muted)
    ui.fill(c,{b.x,b.y+39,b.w,1},.Line)
    content := ui.box(b.x,b.y+40,b.w,b.h-40)
    if s.failed != 0 {
        ui.label(c,content,"Couldn’t load this page. Reload to try again.",.Body,.Muted,.Center)
    } else {
        ui.target(c,content,"Web page",Action.Web_Content)
    }
}
