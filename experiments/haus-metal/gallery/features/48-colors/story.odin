package feature_48_colors
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Accent","Success","Warning","Danger"}
icons := [?]cstring{"paintbrush","checkmark","exclamationmark.triangle","xmark.octagon"}
// The local example uses the Captain color picker's order and sRGB values.
presets := [?]struct{name:cstring,rgb:i32}{
    {"Red",0xef4444},{"Orange",0xea580c},{"Gold",0xb8860b},{"Bright gold",0xffcb38},
    {"Green",0x16a34a},{"Teal",0x0d9488},{"Cyan",0x06b6d4},{"Sky",0x0284c7},
    {"Blue",0x2563eb},{"Indigo",0x6366f1},{"Purple",0xa855f7},{"Pink",0xec4899},
    {"Slate",0x64748b},{"Black",0x000000},
}

story :: proc() -> catalog.Example {
    return {"Color picker","eyedropper","Choose a color from the spectrum, enter a hex value or try a Captain preset.",.Controls,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    p := catalog.inspector(c,r,s,names[:],"Starting color")
    catalog.hint(c,p,"← →","Saturation or hue")
    catalog.hint(c,p,"↑ ↓","Brightness",1)
    catalog.hint(c,p,"Esc","Close picker",2)
    b := ui.center(r.preview,min(f32(394),r.preview.w-54),166,-24)
    ui.card(c,b)
    d := ui.inset(b,18)
    ui.label(c,{d.x,d.y,142,31},names[s.variant],.Label)
    trigger := ui.box(d.x+d.w-112,d.y,112,31)
    ui.swatch(c,{trigger.x+6,trigger.y+4,23,23},s.color.rgb,ui.RADIUS)
    ui.value(c,{trigger.x+38,d.y,72,31},"tint",0,.Detail)
    ui.target(c,trigger,"Choose color",A.Color,s.variant,.Color_Well)
    ui.separator(c,d,45)
    ui.label(c,{d.x,d.y+56,d.w,22},"Color presets",.Detail,.Muted)
    for preset,i in presets {
        slot := ui.box(d.x+f32(i%7)*30,d.y+78+f32(i/7)*30,24,24)
        ui.swatch_option(c,slot,preset.name,preset.rgb,A.Tint,s.color.rgb==preset.rgb)
    }
    ui.button(c,A.Copy,{d.x+d.w-78,d.y+95,78,ui.BUTTON_MD},s.copied==1 ? "Copied" : "Copy",.Secondary,value=i32(catalog.Copy.Draft))
    if s.panel==0 { return }
    popup := ui.popover(c,catalog.window(r),trigger,"Choose color",233,312,radius=ui.RADIUS*2.5)
    inner := ui.inset(popup,8)
    area := ui.box(inner.x,inner.y,inner.w,inner.w)
    track := ui.box(inner.x,inner.y+228,inner.w,19)
    ui.color_picker(c,area,track,s.color,A.Saturation,A.Hue)
    ui.field(c,{inner.x,inner.y+258,inner.w,34},"Hex color",A.Edit,i32(catalog.Input.Hex),filled=true)
}
