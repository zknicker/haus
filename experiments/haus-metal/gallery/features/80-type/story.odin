package typography
import "kit:ui"
import "gallery:catalog"

styles := [?]cstring{"Title","Heading","Body","Mono"}
fonts := [?]ui.Style{.Title,.Heading,.Body,.Mono}

story :: proc() -> catalog.Example {
    return {"Typography","textformat","System typography with optical sizing for the Mac.",.Foundations,draw}
}
draw :: proc(c:^ui.Canvas,r:catalog.Regions,s:catalog.State) {
    b := ui.center(r.preview,r.preview.w-48,100)
    ui.label(c,b,"The quick brown fox",fonts[s.variant],s.toggle == 1 ? .Text : .Muted,.Center)
    panel := ui.inset(r.inspector,20)
    ui.switcher(c,catalog.Action.Toggle,{panel.x,panel.y,panel.w,36},"High contrast",s.toggle == 1)
    for name,i in styles {
        ui.label(c,{panel.x,panel.y+62+f32(i)*60,panel.w,48},name,fonts[i])
        tile := catalog.variant(c,r,s,styles[:],i)
        ui.label(c,tile,"Aa 123",fonts[i],.Text,.Center)
    }
}
