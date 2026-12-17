package feature_12_home
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Task","Plan","Repository","Effort"}
icons := [?]cstring{"square.and.pencil","list.bullet","chevron.left.forwardslash.chevron.right","gauge.medium"}

story :: proc() -> catalog.Example {
    return {"Home composer","square.and.pencil","Start a Task with a Project, Device, model and optional repository.",.Chat,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    p := catalog.inspector(c,r,s,names[:],"Setup")
    catalog.hint(c,p,"↩","Start Task")
    catalog.hint(c,p,"⇧↩","New line",1)
    b := ui.center(r.preview,min(f32(600),r.preview.w-46),94,-24)
    catalog.select_menu(c,{b.x+4,b.y-42,142,34},"Project",catalog.projects[:],s.project,.Project,"number",false)
    ui.prompt(c,b,"Start a Task",A.Edit,A.Submit,i32(catalog.Input.Prompt),s.typed>0 ? .Ready : .Empty,large=true)
    y := b.y+b.h+6
    catalog.select_menu(c,{b.x,y,149,34},"Device",catalog.devices[:],s.device,.Device,"laptopcomputer",false)
    catalog.select_menu(c,{b.x+151,y,155,34},"Model",catalog.models[:],s.model,.Model,"cpu",false)
    if s.variant == 3 {
        catalog.select_menu(c,{b.x+308,y,136,34},"Effort",catalog.efforts[:],s.effort,.Effort,"gauge.medium",false)
    } else if s.variant == 1 {
        ui.switcher(c,A.Toggle,{b.x+316,y,134,34},"Plan first",s.toggle != 0)
    } else {
        repos := [?]cstring{"No repo","haus","website"}
        catalog.select_menu(c,{b.x+308,y,128,34},"Repository",repos[:],s.selection,.Select,"chevron.left.forwardslash.chevron.right",false)
        if s.variant == 2 && s.selection != 0 {
            branches := [?]cstring{"main","dev","preview"}
            catalog.select_menu(c,{b.x+4,y+40,145,32},"Branch",branches[:],s.order,.Order,"arrow.triangle.branch",false)
        }
    }
    if s.sent != 0 {
        ui.banner(c,{b.x,b.y-130,b.w,66},"Task started",catalog.projects[s.project],"checkmark",.Success)
        ui.value(c,{b.x+145,b.y-117,b.w-166,40},"submitted",0,.Detail)
    }
}
