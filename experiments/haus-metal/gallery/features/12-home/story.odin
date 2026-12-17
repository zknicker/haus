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
    row := ui.box(b.x+14-ui.INLINE_EDGE,b.y-ui.INLINE_HEIGHT-8,b.w,ui.INLINE_HEIGHT)
    catalog.inline_menu(c,&row,"Project",catalog.projects[:],s.project,.Project,"number")
    ui.prompt(c,b,"Start a Task",A.Edit,A.Submit,i32(catalog.Input.Prompt),s.typed>0 ? .Ready : .Empty,large=true)
    row.x, row.y = b.x+14-ui.INLINE_EDGE,b.y+b.h+7
    devices := [?]cstring{"Development Mac","Studio Mac","MacBook Pro","Cloud"}
    catalog.inline_menu(c,&row,"Device",devices[:],s.device,.Device,"laptopcomputer")
    catalog.inline_menu(c,&row,"Model",catalog.models[:],s.model,.Model,"cpu")
    if s.variant == 3 {
        catalog.hint(c,p,"Tab","Effort in Model",2)
    } else if s.variant == 1 {
        ui.switcher(c,A.Toggle,{row.x,row.y-5,124,34},"Plan first",s.toggle != 0)
    } else {
        repos := [?]cstring{"No repo","haus/haus","haus/website"}
        catalog.inline_menu(c,&row,"Repository",repos[:],s.selection,.Repository,"chevron.left.forwardslash.chevron.right")
        if s.selection != 0 {
            branches := [?]cstring{"main","dev","preview"}
            branch_width := ui.inline_width(c.measure(branches[s.order],13*c.text_scale))
            if row.x+branch_width > b.x+b.w { row.x,row.y = b.x+14-ui.INLINE_EDGE,row.y+32 }
            catalog.inline_menu(c,&row,"Base branch",branches[:],s.order,.Order,"arrow.triangle.branch")
        }
    }
    if s.sent != 0 {
        ui.banner(c,{b.x,b.y-130,b.w,66},"Task started",catalog.projects[s.project],"checkmark",.Success)
        ui.value(c,{b.x+145,b.y-117,b.w-166,40},"submitted",0,.Detail)
    }
}
