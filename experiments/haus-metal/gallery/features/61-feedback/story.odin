package feature_61_feedback
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Toast","Alert","Error","Banner","Archive"}
icons := [?]cstring{"bell.badge","exclamationmark.triangle","xmark.octagon","info.circle","checkmark.circle"}
notice_icons := [?]cstring{"checkmark.circle","exclamationmark.triangle","xmark.octagon","info.circle"}
titles := [?]cstring{"Task archived","Device offline","Upload failed","Updates available"}
details := [?]cstring{"Removed from active Tasks","Showing synced messages","Check your connection","Restart when you’re ready"}
tones := [?]ui.Tone{.Success,.Warning,.Danger,.Accent}

story :: proc() -> catalog.Example {
    return {"Alerts & toasts","bell.badge","Follow a save from pending to its result, dismiss a banner or undo an archive.",.Feedback,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    if s.variant == 0 {
        saving(c,r,s)
        return
    }
    p := catalog.inspector(c,r,s,names[:],"Feedback")
    catalog.hint(c,p,"↩","Activate")
    b := ui.center(r.preview,min(r.preview.w-56,f32(452)),76)
    toast := s.variant == 4
    variant := toast ? 0 : s.variant
    if s.notice != 0 {
        ui.empty(c,ui.center(r.preview,b.w,120,-26),s.notice==1 ? "checkmark" : "bell.slash",
            s.notice==1 ? (toast ? "Task restored" : "Connected") : "Dismissed","")
        ui.button(c,A.Notice,ui.center(b,128,ui.BUTTON_MD,60),"Show again",.Secondary)
        return
    }
    if s.variant == 2 {
        upload_alert(c,b)
        return
    }
    ui.card(c,b,16)
    ui.item(c,{b.x+12,b.y,b.w-24,b.h},titles[variant],details[variant],notice_icons[variant],tones[variant],120)
    ui.icon_button(c,{b.x+b.w-40,b.y+22,32,32},"Dismiss","xmark",A.Notice,2,.Muted)
    if variant<3 {
        ui.button(c,A.Notice,{b.x+b.w-119,b.y+23,72,ui.BUTTON_MD},toast ? "Undo" : "Retry",.Secondary,value=1)
    }
}

upload_alert :: proc(c:^ui.Canvas,b:ui.Box) {
    ui.card(c,b,ui.RADIUS*3)
    ui.symbol(c,{b.x+13,b.y+13,24,24},"exclamationmark.circle.fill",.Danger_Text,15)
    ui.label(c,{b.x+49,b.y+11,b.w-152,23},"1 file not uploaded · 2 uploaded",.Label,.Danger_Text)
    ui.label(c,{b.x+49,b.y+37,b.w-152,24},"Brief.pdf · The connection was lost.",.Detail,.Muted)
    ui.button(c,A.Notice,{b.x+b.w-88,b.y+12,74,ui.BUTTON_SM},"Dismiss",.Ghost,value=2)
}
