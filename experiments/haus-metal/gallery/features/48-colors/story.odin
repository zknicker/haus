package feature_48_colors
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Accent","Success","Warning","Danger"}
icons := [?]cstring{"paintbrush","checkmark","exclamationmark.triangle","xmark.octagon"}

story :: proc() -> catalog.Example {
    return {"Color picker","eyedropper","Use the Mac color picker, try a Haus swatch or enter a hex value.",.Controls,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    p := catalog.inspector(c,r,s,names[:],"Starting color")
    catalog.hint(c,p,"⌘C","Copy selection")
    b := ui.center(r.preview,min(f32(394),r.preview.w-54),234)
    ui.card(c,b)
    d := ui.inset(b,20)
    ui.label(c,{d.x,d.y,d.w,24},"Custom color",.Label)
    ui.target(c,{d.x,d.y+42,72,39},"Choose color",A.Color,s.variant,.Color_Well)
    catalog.edit(c,{d.x+83,d.y+42,d.w-170,39},"#RRGGBB",.Hex,invalid=s.typed==0)
    ui.button(c,A.Copy,{d.x+d.w-78,d.y+47,78,ui.BUTTON_MD},s.copied==1 ? "Copied" : "Copy",.Secondary,disabled=s.typed==0,value=i32(catalog.Copy.Draft))
    ui.label(c,{d.x,d.y+96,d.w,24},s.typed==0 ? "Use six hexadecimal digits." : "Haus presets",.Detail,s.typed==0 ? .Danger_Text : .Muted)
    inks := [?]ui.Ink{.Accent,.Success,.Warning,.Danger}
    for ink,i in inks {
        slot := ui.box(d.x+f32(i)*50,d.y+139,40,40)
        ui.fill(c,slot,ink,13)
        ui.target(c,slot,names[i],A.Tint,i32(i))
    }
}
