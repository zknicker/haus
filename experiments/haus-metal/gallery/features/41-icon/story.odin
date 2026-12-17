package feature_41_icon
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Actions","Formatting","Pending","Round","Device"}
icons := [?]cstring{"ellipsis","bold.italic.underline","circle.dotted","plus.circle","laptopcomputer"}
tools := [?]cstring{"bell","bookmark","star","pin"}
actions := [?]cstring{"Notify","Bookmark","Favorite","Pin"}
formats := [?]cstring{"Bold","Italic","Underline","Strikethrough"}
formatting := [?]cstring{"bold","italic","underline","strikethrough"}

story :: proc() -> catalog.Example {
    return {"Icon buttons","square.grid.3x1.below.line.grid.1x2","Try icon actions, formatting toggles and a Device row.",.Controls,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    p := catalog.inspector(c,r,s,names[:],"Button type","Enabled")
    catalog.hint(c,p,"Space","Activate")
    b := ui.center(r.preview,208,38)
    enabled := s.toggle != 0
    if s.variant == 4 {
        device_row(c,ui.center(r.preview,min(r.preview.w-56,360),60.375),enabled,s.trigger != 0)
        return
    }
    if s.variant == 2 {
        busy := s.trigger == 0
        box := ui.center(b,152,34)
        ui.button(c,A.Trigger,box,busy ? "Saving…" : "Save",.Secondary,disabled=!enabled)
        if busy { ui.effect(c,{box.x+10,box.y+8,18,18},.Spinner) }
        ui.label(c,ui.center(b,320,24,54),"Press to toggle the pending state.",.Detail,.Muted,.Center)
        return
    }
    format := s.variant == 1
    sizes := [?]f32{ui.BUTTON_SM,ui.BUTTON_MD,ui.SPACE*10}
    d := sizes[s.size]
    strip := ui.center(b,4*d+3*ui.SPACE,d)
    for _,i in tools {
        item := ui.columns(strip,i,4,ui.SPACE)
        bit := i32(1)<<uint(i)
        active := catalog.flag(s,bit)
        ui.icon_toggle(c,item,format ? formats[i] : actions[i],format ? formatting[i] : tools[i],A.Flag,bit,
            active,enabled,s.variant == 3)
    }
}

device_row :: proc(c:^ui.Canvas, b:ui.Box, enabled,opened:bool) {
    start := ui.begin_pressable_feedback(c,b,enabled)
    mark := ui.box(b.x+15,b.y+(b.h-34)/2,34,34)
    ui.fill(c,mark,.Default_Hover,ui.identity_radius(mark.h))
    ui.symbol(c,mark,"laptopcomputer",.Text,10)
    ui.label(c,{b.x+60,b.y+12,b.w-162,20},"Studio Mac",.Detail)
    ui.label(c,{b.x+60,b.y+32,b.w-162,18},opened ? "Details opened" : "Last active just now",.Detail,.Muted)
    ui.label(c,{b.x+b.w-84,b.y,48,b.h},"v4.1.0",.Detail,.Muted,.Right)
    ui.symbol(c,{b.x+b.w-29,b.y,16,b.h},"chevron.right",.Muted,9)
    ui.end_pressable_feedback(c,start,"Studio Mac",A.Trigger,role=.Link)
}
