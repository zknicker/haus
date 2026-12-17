package color
import "kit:ui"
import "gallery:catalog"

styles := [?]cstring{"Accent","Success","Warning","Danger"}
tones := [?]ui.Ink{.Accent,.Success,.Warning,.Danger}


story :: proc() -> catalog.Example {
    return {"Color","paintpalette","Semantic color roles on the active Haus surface.",.Foundations,draw}
}
draw :: proc(c:^ui.Canvas,r:catalog.Regions,s:catalog.State) {
    b := ui.inset(r.preview,32)
    ui.fill(c,b,tones[s.variant],14)
    ui.label(c,ui.center(b,b.w,40,-16),styles[s.variant],.Title,s.variant==0 || s.variant==3 ? .On_Accent : .Base,.Center)
    ui.button(c,catalog.Action.Copy,ui.center(b,146,ui.BUTTON_MD,35),s.copied != 0 ? "Copied" : "Copy hex",.Secondary,value=i32(catalog.Copy.Color))
    panel := ui.inset(r.inspector,20)
    rows := [?]cstring{"Background","Surface","Raised","Border","Text","Muted"}
    inks := [?]ui.Ink{.Base,.Surface,.Raised,.Line,.Text,.Muted}
    ui.label(c,{panel.x,panel.y,panel.w,24},"Neutral roles",.Label)
    for name,i in rows {
        y := panel.y+47+f32(i)*46
        ui.fill(c,{panel.x,y,28,28},inks[i],8)
        ui.stroke(c,{panel.x,y,28,28},.Line,8)
        ui.label(c,{panel.x+40,y,155,28},name)
    }
    for _,i in styles {
        tile := catalog.variant(c,r,s,styles[:],i)
        ui.fill(c,ui.center(tile,tile.w-44,72),tones[i],10)
        ui.value(c,{tile.x+tile.w/2-36,tile.y+tile.h/2-12,88,24},"hex",i32(i),.Mono,i==0 || i==3 ? .On_Accent : .Base)
    }
}
