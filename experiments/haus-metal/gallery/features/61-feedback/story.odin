package feature_61_feedback
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Toast","Alert","Error","Banner"}
icons := [?]cstring{"checkmark.circle","exclamationmark.triangle","xmark.octagon","info.circle"}
titles := [?]cstring{"Task archived","Device offline","Upload failed","Updates available"}
details := [?]cstring{"Removed from active Tasks","Showing synced messages","Check your connection","Restart when you’re ready"}
tones := [?]ui.Tone{.Success,.Warning,.Danger,.Accent}

story :: proc() -> catalog.Example {
    return {"Alerts & toasts","bell.badge","Dismiss a banner, undo an archive and retry a failed action.",.Feedback,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    p := catalog.inspector(c,r,s,names[:],"Feedback")
    catalog.hint(c,p,"↩","Activate")
    b := ui.center(r.preview,min(r.preview.w-56,f32(452)),76)
    toast := s.variant == 0
    if s.notice != 0 {
        ui.empty(c,ui.center(r.preview,b.w,120,-26),s.notice==1 ? "checkmark" : "bell.slash",
            s.notice==1 ? (toast ? "Task restored" : "Connected") : "Dismissed","")
        ui.button(c,A.Notice,ui.center(b,128,ui.BUTTON_MD,60),"Show again",.Secondary)
        return
    }
    ui.card(c,b,16)
    ui.item(c,{b.x+12,b.y,b.w-24,b.h},titles[s.variant],details[s.variant],icons[s.variant],tones[s.variant],120)
    ui.icon_button(c,{b.x+b.w-40,b.y+22,32,32},"Dismiss","xmark",A.Notice,2,.Muted)
    if s.variant<3 {
        ui.button(c,A.Notice,{b.x+b.w-119,b.y+23,72,ui.BUTTON_MD},toast ? "Undo" : "Retry",.Secondary,value=1)
    }
}
