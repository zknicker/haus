package feature_23_inbox
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Open","Custom answer","Empty","Error"}
icons := [?]cstring{"tray","text.cursor","checkmark","exclamationmark.triangle"}

story :: proc() -> catalog.Example {
    return {"Inbox","tray","Review an open Decision addressed to you. Answering removes it from Inbox.",.Workspace,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    p := catalog.inspector(c,r,s,names[:],"Inbox")
    catalog.hint(c,p,"1 / 2","Answer")
    catalog.hint(c,p,"↩","Send reply",1)
    b := ui.center(r.preview,min(f32(444),r.preview.w-48),306)
    if s.variant==2 || s.sent!=0 || s.notice!=0 {
        ui.empty(c,b,"tray","You’re all caught up","New Decisions will appear here.")
    } else if s.variant==3 && !catalog.flag(s,1) {
        ui.empty(c,b,"wifi.slash","Couldn’t load Inbox","Please try again.")
        ui.button(c,A.Flag,ui.center(b,110,ui.BUTTON_MD,99),"Try again",.Secondary,value=1)
    } else if s.selection==1 {
        ui.button(c,A.Select,{r.preview.x+16,r.preview.y+14,122,ui.BUTTON_MD},"Back to Inbox",.Ghost)
        catalog.decision(c,r.preview,s,.Open)
    } else { catalog.inbox_decision(c,r.preview,s) }
}
