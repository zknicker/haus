package feature_09_chat
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Project","Captain","Reply","Offline","Live"}
icons := [?]cstring{"number","person.crop.circle","arrowshape.turn.up.left","wifi.slash","text.bubble"}

LIVE :: 4

story :: proc() -> catalog.Example {
    return {"AI chat","bubble.left.and.bubble.right","Select a message, reply, react or send a local draft to Blippy.",.Chat,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    toggle:cstring = "Show reactions"
    if s.variant == LIVE { toggle = nil }
    p := catalog.inspector(c,r,s,names[:],"Conversation",toggle)
    catalog.hint(c,p,"↩","Send")
    catalog.hint(c,p,"⇧↩","New line",1)
    if s.variant == LIVE {
        live(c,r,s)
        return
    }
    catalog.hint(c,p,"⌘↩","New line",2)
    catalog.hint(c,p,"⌃↩","Message menu",3)
    catalog.chat(c,r,s)
}

live :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    b := ui.inset(r.preview,18)
    ui.label(c,{b.x,b.y,b.w-252,30},"Blippy",.Label)
    ui.button(c,A.Step,{b.x+b.w-244,b.y,124,30},"Load earlier",.Outline,value=1,disabled=s.step>=4)
    ui.button(c,A.Trigger,{b.x+b.w-112,b.y,112,30},"Receive",.Secondary)
    h := catalog.composer_height(s)
    ui.push(c,{kind=.Card,box={b.x,b.y+42,b.w,b.h-h-54},ink=.Workspace,radius=ui.RADIUS*3,option=i32(A.Step)})
    catalog.composer(c,{b.x,b.y+b.h-h,b.w,h},s,placeholder="Message Blippy")
}
