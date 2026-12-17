package feature_65_activity
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Working","Waiting","Idle","Failed"}
icons := [?]cstring{"bolt","pause","circle","exclamationmark"}
details := [?]cstring{"Thinking…","Needs your answer","Available","Connection lost"}
inks := [?]ui.Ink{.Accent,.Warning,.Muted,.Danger}
tones := [?]ui.Tone{.Accent,.Warning,.Neutral,.Danger}

story :: proc() -> catalog.Example {
    return {"Activity marks","waveform.path.ecg","See how shape, labels and motion distinguish Captain activity.",.Feedback,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    p := catalog.inspector(c,r,s,names[:],"Activity","Animate")
    catalog.hint(c,p,"Space","Pause effects")
    b := ui.center(r.preview,320,126)
    ui.photo(c,{b.x,b.y+6,44,44},"blippy",13)
    ui.label(c,{b.x+58,b.y+4,184,24},"Blippy",.Label)
    ui.label(c,{b.x+58,b.y+28,212,21},details[s.variant],.Detail,.Muted)
    if s.variant==0 && s.toggle!=0 {
        ui.effect(c,{b.x+b.w-56,b.y+12,44,17},.Thinking)
    } else { ui.symbol(c,{b.x+b.w-40,b.y+8,34,34},icons[s.variant],inks[s.variant],16) }
    ui.separator(c,b,70)
    ui.label(c,{b.x,b.y+87,120,30},"Task status",.Detail,.Muted)
    ui.chip(c,{b.x+b.w-106,b.y+88,106,26},names[s.variant],tones[s.variant],icons[s.variant])
}
