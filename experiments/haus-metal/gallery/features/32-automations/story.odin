package feature_32_automations
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Reminder","Webhook","GitHub"}
icons := [?]cstring{"clock","bolt","arrow.triangle.branch"}
titles := [?]cstring{"Morning digest","New support ticket","Review changes"}

story :: proc() -> catalog.Example {
    return {"Automations","bolt.badge.clock","Try a scheduled reminder or simulate an incoming Trigger event.",.Workspace,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    p := catalog.inspector(c,r,s,names[:],"Source")
    ui.label(c,{p.x,p.y,p.w,25},"Owner",.Label)
    ui.item(c,{p.x,p.y+32,p.w,55},"Blippy",s.variant==0 ? "#product" : "Direct message","person",.Accent)
    b := ui.center(r.preview,min(f32(426),r.preview.w-48),344)
    ui.card(c,b)
    d := ui.inset(b,20)
    ui.item(c,{d.x,d.y,d.w,50},titles[s.variant],names[s.variant],icons[s.variant],.Accent)
    ui.separator(c,d,69)
    ui.switcher(c,A.Toggle,{d.x,d.y+79,d.w,41},s.variant==0 ? "Scheduled" : "Armed",s.toggle!=0)
    if s.variant==0 {
        choices := [?]cstring{"Weekdays","Every day","Weekly"}
        catalog.select_menu(c,{d.x,d.y+132,162,34},"Cadence",choices[:],s.selection,.Select,"calendar")
        ui.label(c,{d.x+176,d.y+132,d.w-176,34},"9 AM · New York",.Detail,.Muted)
    } else {
        ui.label(c,{d.x,d.y+131,d.w-133,35},s.variant==1 ? "Webhook event" : "Pull request opened",.Label)
        ui.button(c,A.Step,{d.x+d.w-122,d.y+134,122,ui.BUTTON_MD},"Test locally",.Secondary,disabled=s.toggle==0,value=1)
    }
    ui.disclosure(c,{d.x,d.y+188,d.w-68,35},"History",A.Trigger,0,s.trigger==1)
    ui.disclosure_body(c,{d.x,d.y+223,d.w,68},A.Trigger,0)
    ui.value(c,{d.x+d.w-49,d.y+188,44,35},"count",s.step+1,.Mono,.Muted)
    if s.trigger!=0 {
        ui.item(c,{d.x+12,d.y+234,d.w-16,52},s.step>0 ? "Local test" : "Last run",s.step>0 ? "Received just now" : "Completed · 9 AM","checkmark",.Success)
    }
}
