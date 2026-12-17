package feature_61_feedback
import "kit:ui"
import "gallery:catalog"

Save_Notice :: enum i32 { Dismissed = 0, Saving = 21, Saved, Failed, Dismissed_Pending }

saving :: proc(c:^ui.Canvas,r:catalog.Regions,s:catalog.State) {
    notice := Save_Notice(s.notice)
    pending := notice == .Saving || notice == .Dismissed_Pending
    p := ui.inset(r.inspector,20)
    p.y += 30
    ui.label(c,{p.x,p.y,p.w,24},"Save outcome",.Label)
    ui.button(c,A.Notice,{p.x,p.y+34,p.w,ui.BUTTON_MD},"Complete save",.Secondary,
        disabled=!pending,value=i32(Save_Notice.Saved))
    ui.button(c,A.Notice,{p.x,p.y+72,p.w,ui.BUTTON_MD},"Fail save",.Outline,
        disabled=!pending,value=i32(Save_Notice.Failed))

    b := ui.center(r.preview,min(r.preview.w-56,f32(376)),120)
    ui.label(c,{b.x,b.y,b.w,27},"Captain settings",.Heading)
    ui.label(c,{b.x,b.y+34,b.w,24},"Apply updated settings to Blippy.",.Detail,.Muted)
    ui.button(c,A.Notice,{b.x,b.y+78,136,ui.BUTTON_MD},"Save changes",.Primary,value=i32(Save_Notice.Saving))
    if notice == .Dismissed || notice == .Dismissed_Pending { return }

    save_toast(c,r,notice,s.paused == 0 && s.reduce_motion == 0)
}

save_toast :: proc(c:^ui.Canvas,r:catalog.Regions,notice:Save_Notice,animated:bool) {
    title: cstring
    detail: cstring
    icon: cstring
    ink: ui.Ink
    switch notice {
    case .Saving: title, icon, ink = "Saving…", "circle.dotted", .Text
    case .Saved:
        title, detail, icon, ink = "Saved", "Takes effect on each Captain's next session.",
            "checkmark.circle.fill", .Success_Text
    case .Failed: title, detail, icon, ink = "Save failed", "Try saving again.", "xmark.circle.fill", .Danger_Text
    case .Dismissed, .Dismissed_Pending: return
    }

    padding :: ui.SPACE*4
    gutter :: ui.SPACE*1.5
    width :: 360
    label_w :: width - 2*padding - 24 - gutter
    wraps := notice == .Saved && c.measure(detail,13*c.text_scale) > label_w
    height: f32 = detail == nil ? 48 : wraps ? 78 : 60
    b := ui.box(r.bar.x+r.bar.w-width-padding,r.bar.y+r.bar.h+ui.SPACE*3,width,height)
    ui.card(c,b,ui.RADIUS*3)
    indicator := ui.box(b.x+padding,b.y+12,24,24)
    if notice == .Saving && animated { ui.effect(c,ui.center(indicator,16,16),.Spinner) }
    else { ui.symbol(c,indicator,icon,ink,15) }

    x := indicator.x+indicator.w+gutter
    ui.label(c,{x,b.y+10,label_w,24},title,.Label)
    if wraps {
        ui.label(c,{x,b.y+32,label_w,18},"Takes effect on each Captain's",.Detail,.Muted)
        ui.label(c,{x,b.y+50,label_w,18},"next session.",.Detail,.Muted)
    } else if detail != nil {
        ui.label(c,{x,b.y+32,label_w,18},detail,.Detail,.Muted)
    }

    close_edge :: ui.SPACE
    close_size :: ui.SPACE*5
    close_radius :: ui.RADIUS*1.5
    close := ui.box(b.x+b.w+close_edge-close_size,b.y-close_edge,close_size,close_size)
    reveal := ui.reveal(c,{b.x,b.y-close_edge,b.w+close_edge,b.h+close_edge})
    ui.fill(c,close,.Overlay,close_radius)
    ui.stroke(c,close,.Line,close_radius)
    button := ui.begin_appearance(c,close,.Ghost,close_radius,false)
    ui.symbol(c,close,"xmark",.Text,ui.SPACE*3)
    ui.end_appearance(c,button)
    ui.target(c,close,"Dismiss toast",A.Notice,i32(Save_Notice.Dismissed),radius=close_radius)
    ui.end_reveal(c,reveal)
}
