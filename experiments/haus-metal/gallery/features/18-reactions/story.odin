package feature_18_reactions
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Reactions","Signature","Picker"}
icons := [?]cstring{"face.smiling","person.crop.circle","square.grid.3x3"}

story :: proc() -> catalog.Example {
    return {"Emoji & reactions","face.smiling","React to a message or select a signature emoji for a Captain.",.Chat,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    p := catalog.inspector(c,r,s,names[:],"Usage")
    catalog.hint(c,p,"← ↑ ↓ →","Move")
    catalog.hint(c,p,"Space","Toggle",1)
    single := s.variant==1
    if s.variant==2 {
        trigger := ui.center(r.preview,145,ui.BUTTON_MD,-20)
        ui.button(c,A.Panel,trigger,"Add reaction",.Secondary,value=2)
        more := catalog.reaction_strip(c,ui.center(r.preview,396,26,44),s)
        if s.panel!=0 { catalog.reaction_picker(c,r,s,s.panel==1 ? more : trigger) }
        return
    }
    b := ui.center(r.preview,382,390)
    more:ui.Box
    if single {
        ui.photo(c,{b.x,b.y,38,38},"tiny",ui.identity_radius(38))
        ui.label(c,{b.x+55,b.y,122,38},"Tiny",.Subtitle)
        ui.label(c,{b.x+97,b.y,40,38},ui.reactions[s.selection].emoji,.Heading,.Text,.Center)
    } else {
        ui.label(c,{b.x,b.y,b.w,23},"Ready for review!",.Label)
        more = catalog.reaction_strip(c,{b.x,b.y+30,b.w,26},s)
    }
    catalog.reaction_grid(c,ui.center(b,256,304,34),s,single)
    if s.panel!=0 { catalog.reaction_picker(c,r,s,more) }
}
