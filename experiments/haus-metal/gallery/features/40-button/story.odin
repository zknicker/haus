package button
import "gallery:ui"

styles := [?]cstring{"Primary","Secondary","Outline","Danger"}
tones := [?]ui.Ink{.Accent,.Raised,.Surface,.Danger}
actions := [?]cstring{"Continue","Save draft","Preview","Remove"}
receipts := [?]cstring{"Done","Saved","Opened","Removed"}

story :: proc() -> ui.Example {
    return {"Buttons","cursorarrow.click","Actions with immediate feedback, disabled states and clear hierarchy.",.Controls,draw}
}
draw :: proc(c:^ui.Canvas,r:ui.Regions,s:ui.State) {
    i := s.variant
    b := ui.center(r.preview,112+f32(s.size)*24,32+f32(s.size)*8)
    ui.button(c,b,s.trigger == 0 ? actions[i] : receipts[i],s.toggle == 0 ? .Raised : tones[i],s.toggle == 0)
    ui.options(c,r,s,"Enabled",styles[:])
    for _,j in styles {
        tile := ui.variant(c,r,s,styles[:],j)
        sample := ui.center(tile,110,36)
        ui.button(c,sample,actions[j],tones[j],interactive=false)
    }
}
