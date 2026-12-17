package feature_46_date
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Date","Date and time","Calendar","Due date"}
icons := [?]cstring{"calendar","clock","calendar.badge.clock","checklist"}

story :: proc() -> catalog.Example {
    return {"Date & time","calendar","Set a reminder with the Mac date editor or choose an Issue’s due date.",.Controls,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    if s.variant == 3 {
        issue_date(c,r,s)
        return
    }
    p := catalog.inspector(c,r,s,names[:],"Date picker")
    ui.label(c,{p.x,p.y,p.w,24},"Selected date",.Label)
    ui.value(c,{p.x,p.y+27,p.w,26},"date",0,.Detail,.Muted)
    calendar := s.variant == 2
    b := ui.center(r.preview,calendar ? 266 : 246,calendar ? 196 : 31)
    ui.label(c,{b.x,b.y-40,b.w,24},"Remind me",.Label)
    ui.target(c,b,"Reminder date",A.Date,s.variant,.Date)
    ui.button(c,A.Trigger,{b.x,b.y+b.h+22,148,ui.BUTTON_MD},s.trigger == 0 ? "Set reminder" : "Remove",s.trigger == 0 ? .Primary : .Secondary)
    if s.trigger == 1 {
        ui.symbol(c,{b.x+166,b.y+b.h+22,36,ui.BUTTON_MD},"checkmark.circle",.Success,17)
    }
}
