package feature_09_chat
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Project","Captain","Reply","Offline"}
icons := [?]cstring{"number","person.crop.circle","arrowshape.turn.up.left","wifi.slash"}

story :: proc() -> catalog.Example {
    return {"AI chat","bubble.left.and.bubble.right","Select a message, reply, react or send a local draft to Blippy.",.Chat,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    p := catalog.inspector(c,r,s,names[:],"Conversation","Show reactions")
    catalog.hint(c,p,"↩","Send")
    catalog.hint(c,p,"⇧↩","New line",1)
    catalog.hint(c,p,"⌘↩","New line",2)
    catalog.hint(c,p,"⌃↩","Message menu",3)
    catalog.chat(c,r,s)
}
