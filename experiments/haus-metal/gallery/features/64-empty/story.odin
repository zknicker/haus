package feature_64_empty
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Empty","Loading","No results","Offline"}
icons := [?]cstring{"tray","circle.dotted","magnifyingglass","wifi.slash"}
titles := [?]cstring{"No Tasks yet","Loading","No matches","You’re offline"}
details := [?]cstring{"Start with a small question.","","Try removing a filter.","New messages will arrive when you reconnect."}
actions := [?]cstring{"New Task","Finish","Clear filters","Reconnect"}

story :: proc() -> catalog.Example {
    return {"Empty & loading","square.dashed","Check initial load, a blank workspace, no results and recovery.",.Feedback,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    _ = catalog.inspector(c,r,s,names[:],"Screen")
    b := ui.center(r.preview,min(f32(404),r.preview.w-52),242,-14)
    if s.trigger != 0 {
        ui.item(c,ui.center(b,b.w,56),"Review the latest build","Tiny · Just now","checklist",.Success)
        ui.button(c,A.Trigger,ui.center(b,106,ui.BUTTON_MD,80),"Reset list",.Secondary)
    } else if s.variant==1 {
        for i in 0..<3 {
            y := b.y+f32(i)*68
            ui.fill(c,{b.x,y,39,39},.Raised,12)
            ui.fill(c,{b.x+54,y+3,b.w*0.42,12},.Raised,6)
            ui.fill(c,{b.x+54,y+24,b.w*0.66,10},.Raised,5)
        }
        ui.effect(c,ui.center(b,22,22,103),.Spinner)
        ui.button(c,A.Trigger,ui.center(b,124,ui.BUTTON_MD,146),"Finish loading",.Secondary)
    } else {
        ui.empty(c,b,icons[s.variant],titles[s.variant],details[s.variant])
        ui.button(c,A.Trigger,ui.center(b,128,ui.BUTTON_MD,102),actions[s.variant],.Secondary)
    }
}
