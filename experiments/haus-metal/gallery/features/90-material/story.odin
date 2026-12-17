package material
import "kit:ui"
import "gallery:catalog"

styles := [?]cstring{"Glass","Chrome","Pearl","Haze"}

story :: proc() -> catalog.Example {
    return {"Materials","cube","Light, depth and surface finishes rendered in Metal.",.Foundations,draw}
}

draw :: proc(c:^ui.Canvas,r:catalog.Regions,s:catalog.State) {
    if s.toggle != 0 { ui.effect(c,ui.inset(r.preview,2),.Grid,s.palette) }
    d := min(r.preview.w,r.preview.h)
    ui.effect(c,ui.center(r.preview,d,d),.Orb,s.palette,4+s.variant,f32(s.amount)/100)
    catalog.settings(c,r,s,"Reflection","Show grid")
    for _,i in styles {
        tile := catalog.variant(c,r,s,styles[:],i)
        ui.effect(c,ui.center(tile,tile.h,tile.h),.Orb,s.palette,4+i32(i),f32(s.amount)/100)
    }
}
