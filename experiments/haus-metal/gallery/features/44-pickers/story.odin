package feature_44_pickers
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Select","Inline","Model","Device"}
icons := [?]cstring{"list.bullet","text.cursor","cpu","laptopcomputer"}

story :: proc() -> catalog.Example {
    return {"Select & menus","chevron.up.chevron.down","Choose a model and effort, switch Devices or edit a Project inline.",.Controls,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    p := catalog.inspector(c,r,s,names[:],"Picker")
    catalog.hint(c,p,"Space","Open menu")
    catalog.hint(c,p,"↑ ↓","Choose",1)
    catalog.hint(c,p,"↩","Confirm",2)
    b := ui.center(r.preview,328,96)
    if s.variant < 2 {
        ui.label(c,{b.x,b.y,b.w,23},"Project",.Label)
        if s.variant==1 {
            row := ui.box(b.x,b.y+34,b.w,ui.INLINE_HEIGHT)
            catalog.inline_menu(c,&row,"Choose Project",catalog.projects[:],s.project,.Project,"number")
        } else {
            catalog.select_menu(c,{b.x,b.y+34,b.w,38},"Choose Project",catalog.projects[:],s.project,.Project,"number")
        }
    } else if s.variant == 2 {
        ui.label(c,{b.x,b.y,168,23},"Model",.Label)
        ui.label(c,{b.x+200,b.y,122,23},"Effort",.Label)
        catalog.select_menu(c,{b.x,b.y+34,186,38},"Choose model",catalog.models[:],s.model,.Model,"cpu")
        catalog.select_menu(c,{b.x+200,b.y+34,128,38},"Choose effort",catalog.efforts[:],s.effort,.Effort)
    } else {
        ui.label(c,{b.x,b.y,b.w,23},"Run on",.Label)
        catalog.select_menu(c,{b.x,b.y+34,b.w,38},"Choose Device",catalog.devices[:],s.device,.Device,"laptopcomputer")
    }
}
