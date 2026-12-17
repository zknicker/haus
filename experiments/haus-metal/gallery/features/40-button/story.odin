package button
import "kit:ui"
import "gallery:catalog"

styles := [?]cstring{"Primary","Secondary","Outline","Danger","Ghost","Soft danger","Tertiary"}
tones := [?]ui.Button{.Primary,.Secondary,.Outline,.Danger,.Ghost,.Danger_Soft,.Tertiary}
actions := [?]cstring{"Continue","Save draft","Preview","Remove","More","Archive","Later"}
receipts := [?]cstring{"Done","Saved","Opened","Removed","Less","Undo","Set"}

story :: proc() -> catalog.Example {
    return {"Buttons","cursorarrow.click","Actions with immediate feedback, disabled states and clear hierarchy.",.Controls,draw}
}
draw :: proc(c:^ui.Canvas,r:catalog.Regions,s:catalog.State) {
    i := s.variant
    sizes := [?]f32{ui.BUTTON_SM,ui.BUTTON_MD,38}
    b := ui.center(r.preview,114+f32(s.size)*12,sizes[s.size])
    ui.button(c,catalog.Action.Trigger,b,s.trigger == 0 ? actions[i] : receipts[i],tones[i],s.toggle == 0)
    catalog.options(c,r,s,"Enabled",styles[:])
    for _,j in styles {
        tile := catalog.variant(c,r,s,styles[:],j)
        sample := ui.center(tile,min(tile.w-20,98),ui.BUTTON_MD)
        ui.button(c,catalog.Action.Trigger,sample,actions[j],tones[j],interactive=false)
    }
}
