package feature_31_pages
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Page","Widget","Image"}
icons := [?]cstring{"doc.richtext","chart.bar","photo"}
files := [?]cstring{"Review.md","Progress","Cove.png"}
titles := [?]cstring{"Review","Progress","Cove.png"}
details := [?]cstring{"Page","Widget","Image"}
list := [?]cstring{"Check the draft","Review links","Share with Tiny"}
periods := [?]cstring{"Week","Month"}

story :: proc() -> catalog.Example {
    return {"Pages & widgets","rectangle.on.rectangle.angled","Open an artifact beside its message and inspect a local widget.",.Chat,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    p := catalog.inspector(c,r,s,names[:],"Attachment")
    catalog.hint(c,p,"↩","Open beside")
    catalog.hint(c,p,"⌃↩","Card menu",1)
    b := ui.inset(r.preview,18)
    left := b
    if s.trigger!=0 {
        mid := ui.split(c,b,f32(s.split),211,A.Split)
        left.w = mid-b.x-11
        area := ui.box(mid+12,b.y,b.x+b.w-mid-14,b.h)
        ui.label(c,{area.x,area.y,area.w-34,34},files[s.variant],.Label)
        ui.icon_button(c,{area.x+area.w-32,area.y,32,32},"Close page","xmark",A.Trigger,1)
        ui.separator(c,area,43)
        if s.variant==0 {
            ui.label(c,{area.x,area.y+72,area.w,29},"Weekly review",.Heading)
            for text,i in list {
                bit := i32(1)<<uint(i)
                ui.choice(c,{area.x,area.y+118+f32(i)*44,area.w,38},text,A.Flag,bit,catalog.flag(s,bit))
            }
        } else if s.variant==1 {
            ui.segments(c,A.Select,{area.x,area.y+75,area.w,36},periods[:],s.selection)
            ui.label(c,{area.x,area.y+148,area.w,38},s.selection==0 ? "38 Tasks" : "161 Tasks",.Heading)
            ui.progress(c,{area.x,area.y+212,area.w,8},"Share complete",s.selection==0 ? 76 : 93,.Success)
            ui.label(c,{area.x,area.y+240,area.w,25},s.selection==0 ? "76% complete" : "93% complete",.Detail,.Muted)
        } else {
            side := min(area.w,area.h-68)
            ui.photo(c,ui.center(area,side,side,26),"cove-avatar-experiment",ui.RADIUS*0.75)
        }
    }
    d := ui.center(left,min(left.w,f32(380)),198)
    ui.photo(c,{d.x,d.y,30,30},"tiny",ui.identity_radius(30))
    ui.label(c,{d.x+42,d.y,d.w-46,30},"Tiny",.Label,.Accent_Text)
    ui.label(c,{d.x,d.y+46,d.w,26},"Ready for review.",.Body)
    tile := ui.box(d.x,d.y+91,d.w,78)
    ui.card(c,tile)
    ui.item(c,{tile.x+12,tile.y,tile.w-24,tile.h},titles[s.variant],details[s.variant],icons[s.variant],.Accent,30)
    ui.symbol(c,{tile.x+tile.w-38,tile.y,30,78},s.trigger==0 ? "arrow.right" : "xmark",.Muted,13)
    ui.target(c,tile,titles[s.variant],A.Trigger,radius=ui.RADIUS*3)
    ui.menu_item(c,s.trigger==0 ? "Open beside" : "Close page",A.Trigger)
    ui.menu_item(c,"Copy title",A.Copy)
}
