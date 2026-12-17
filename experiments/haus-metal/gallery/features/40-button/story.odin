package button
import "kit:ui"
import "gallery:catalog"

styles := [?]cstring{"Primary","Secondary","Outline","Danger"}
tones := [?]ui.Ink{.Accent,.Raised,.Surface,.Danger}
actions := [?]cstring{"Continue","Save draft","Preview","Remove"}
receipts := [?]cstring{"Done","Saved","Opened","Removed"}

story :: proc() -> catalog.Example {
    return {"Buttons","cursorarrow.click","Actions with immediate feedback, disabled states and clear hierarchy.",.Controls,draw}
}
draw :: proc(c:^ui.Canvas,r:catalog.Regions,s:catalog.State) {
    i := s.variant
    b := ui.center(r.preview,112+f32(s.size)*24,32+f32(s.size)*8)
    ui.button(c,catalog.Action.Trigger,b,s.trigger == 0 ? actions[i] : receipts[i],s.toggle == 0 ? .Raised : tones[i],s.toggle == 0)
    catalog.options(c,r,s,"Enabled",styles[:])
    for _,j in styles {
        tile := catalog.variant(c,r,s,styles[:],j)
        sample := ui.center(tile,110,36)
        ui.button(c,catalog.Action.Trigger,sample,actions[j],tones[j],interactive=false)
    }
}
