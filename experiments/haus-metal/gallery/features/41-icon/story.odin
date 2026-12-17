package feature_41_icon
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Actions","Formatting","Pending","Round"}
icons := [?]cstring{"ellipsis","bold.italic.underline","circle.dotted","plus.circle"}
tools := [?]cstring{"bell","bookmark","star","pin"}
actions := [?]cstring{"Notify","Bookmark","Favorite","Pin"}
formats := [?]cstring{"Bold","Italic","Underline","Strikethrough"}
formatting := [?]cstring{"bold","italic","underline","strikethrough"}

story :: proc() -> catalog.Example {
    return {"Icon buttons","square.grid.3x1.below.line.grid.1x2","Try an icon action, a toggle group and a pending action.",.Controls,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    p := catalog.inspector(c,r,s,names[:],"Button type","Enabled")
    catalog.hint(c,p,"Space","Activate")
    b := ui.center(r.preview,208,38)
    enabled := s.toggle != 0
    if s.variant == 2 {
        busy := s.trigger == 0
        box := ui.center(b,152,34)
        ui.button(c,A.Trigger,box,busy ? "Saving…" : "Save",.Secondary,disabled=!enabled)
        if busy { ui.effect(c,{box.x+10,box.y+8,18,18},.Spinner) }
        ui.label(c,ui.center(b,320,24,54),"Press to toggle the pending state.",.Detail,.Muted,.Center)
        return
    }
    format := s.variant == 1
    if format { ui.fill(c,ui.inset(b,5),.Secondary,12) }
    for _,i in tools {
        item := ui.columns(b,i,4,7)
        bit := i32(1)<<uint(i)
        active := catalog.flag(s,bit)
        if active || s.variant == 3 { ui.fill(c,item,active ? .Text : .Raised,s.variant==3 ? 19 : 10) }
        ui.icon_button(c,item,format ? formats[i] : actions[i],format ? formatting[i] : tools[i],A.Flag,bit,
            active ? .Base : .Text,enabled,.Check,active)
    }
}
