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
    name := s.trigger == 0 ? actions[i] : receipts[i]
    b := button_box(c,r.preview,name,s.size)
    ui.button(c,catalog.Action.Trigger,b,name,tones[i],s.toggle == 0)
    catalog.options(c,r,s,"Enabled",styles[:])
    for _,j in styles {
        tile := catalog.variant(c,r,s,styles[:],j)
        sample := button_box(c,tile,actions[j],1)
        ui.button(c,catalog.Action.Trigger,sample,actions[j],tones[j],interactive=false)
    }
}

button_box :: proc(c:^ui.Canvas, region:ui.Box, title:cstring, size:i32) -> ui.Box {
    heights := [?]f32{ui.BUTTON_SM,ui.BUTTON_MD,ui.SPACE*10}
    padding := [?]f32{ui.SPACE*2.25,ui.SPACE*2.75,ui.SPACE*4}
    width := min(region.w, c.measure(title,13*c.text_scale)+2*padding[size])
    return ui.center(region,width,heights[size])
}
