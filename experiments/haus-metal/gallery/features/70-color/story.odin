package color
import "kit:ui"
import "gallery:catalog"

styles := [?]cstring{"Accent","Success","Warning","Danger"}
tones := [?]ui.Ink{.Accent,.Success,.Warning,.Danger}
dark := [?]cstring{"#0485F7","#17C964","#F7B750","#DB3B3E"}

story :: proc() -> catalog.Example {
    return {"Color","paintpalette","Semantic color roles on the active Haus surface.",.Foundations,draw}
}
draw :: proc(c:^ui.Canvas,r:catalog.Regions,s:catalog.State) {
    b := ui.inset(r.preview,32)
    ui.fill(c,b,tones[s.variant],14)
    ui.label(c,ui.inset(b,20),styles[s.variant],.Title,.Base,.Center)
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
        if s.light == 0 { ui.label(c,tile,dark[i],.Mono,.Base,.Center) }
    }
}
