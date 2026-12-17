package feature_11_prompt
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Message","Failed","Working","Voice"}
icons := [?]cstring{"bubble.left","exclamationmark.circle","stop.circle","waveform"}

story :: proc() -> catalog.Example {
    return {"Prompt input","text.bubble","Write a prompt, attach a file and test send, retry and stop.",.Chat,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    p := catalog.inspector(c,r,s,names[:],"Delivery")
    catalog.hint(c,p,"↩","Send")
    catalog.hint(c,p,"⇧↩","New line",1)
    catalog.hint(c,p,"⌘↩","New line",2)
    catalog.hint(c,p,"⌘Z","Undo",3)
    b := ui.center(r.preview,min(f32(570),r.preview.w-56),ui.PROMPT_ROW)
    b.h = catalog.composer_height(s)
    b.y += ui.PROMPT_ROW-b.h
    failed := s.variant == 1 && s.sent == 0
    if failed { ui.push(c,{kind=.Initial_Text,text="Send the latest build to the team."}) }
    working := s.variant == 2 && !catalog.flag(s,8)
    if s.variant == 3 && s.sent == 0 {
        wave := ui.box(b.x,b.y-118,b.w,78)
        ui.effect(c,wave,.Wave,0,s.trigger != 0 ? 1 : 3,0.8)
        ui.button(c,A.Trigger,{b.x,b.y+b.h+22,142,ui.BUTTON_MD},s.trigger != 0 ? "Stop preview" : "Preview voice",.Secondary)
        ui.label(c,{b.x+158,b.y+b.h+22,245,ui.BUTTON_MD},"Simulated microphone",.Detail,.Muted)
    }
    catalog.composer(c,b,s,failed,working)
    if s.sent != 0 {
        catalog.receipt(c,r,{b.x+b.w-350,b.y-143,350,125},s)
    } else if failed {
        ui.label(c,{b.x,b.y+b.h+12,b.w,24},"Couldn’t confirm delivery. Edit and retry.",.Detail,.Danger_Text)
    } else if s.variant == 2 {
        ui.label(c,{b.x,b.y+b.h+12,b.w,24},working ? "Working · type to steer" : "Stopped",.Detail,.Muted)
    }
    catalog.history(c,r,s)
}
