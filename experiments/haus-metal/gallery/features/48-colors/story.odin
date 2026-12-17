package feature_48_colors
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Accent","Success","Warning","Danger"}
icons := [?]cstring{"paintbrush","checkmark","exclamationmark.triangle","xmark.octagon"}

story :: proc() -> catalog.Example {
    return {"Color picker","eyedropper","Choose a color from the spectrum, enter a hex value or try a Haus preset.",.Controls,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    p := catalog.inspector(c,r,s,names[:],"Starting color")
    catalog.hint(c,p,"← →","Saturation or hue")
    catalog.hint(c,p,"↑ ↓","Brightness",1)
    catalog.hint(c,p,"Esc","Close picker",2)
    b := ui.center(r.preview,min(f32(394),r.preview.w-54),166,-24)
    ui.card(c,b,14)
    d := ui.inset(b,18)
    ui.label(c,{d.x,d.y,142,31},names[s.variant],.Label)
    trigger := ui.box(d.x+d.w-112,d.y,112,31)
    ui.swatch(c,{trigger.x+6,trigger.y+4,23,23},s.color.rgb,6)
    ui.value(c,{trigger.x+38,d.y,72,31},"tint",0,.Detail)
    ui.target(c,trigger,"Choose color",A.Color,s.variant,.Color_Well,radius=7)
    ui.separator(c,d,45)
    ui.label(c,{d.x,d.y+58,d.w,22},"Haus presets",.Detail,.Muted)
    inks := [?]ui.Ink{.Accent,.Success,.Warning,.Danger}
    for ink,i in inks {
        slot := ui.box(d.x+f32(i)*44,d.y+92,34,34)
        ui.fill(c,slot,ink,9)
        ui.target(c,slot,names[i],A.Tint,i32(i))
    }
    ui.button(c,A.Copy,{d.x+d.w-78,d.y+95,78,ui.BUTTON_MD},s.copied==1 ? "Copied" : "Copy",.Secondary,value=i32(catalog.Copy.Draft))
    if s.panel==0 { return }
    popup := ui.popover(c,catalog.window(r),trigger,"Choose color",233,312)
    inner := ui.inset(popup,8)
    area := ui.box(inner.x,inner.y,inner.w,inner.w)
    track := ui.box(inner.x,inner.y+228,inner.w,19)
    ui.color_picker(c,area,track,s.color,A.Saturation,A.Hue)
    ui.field(c,{inner.x,inner.y+258,inner.w,34},"Hex color",A.Edit,i32(catalog.Input.Hex),invalid=s.typed==0,filled=true)
}
