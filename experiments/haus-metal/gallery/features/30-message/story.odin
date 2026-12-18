package message
import "kit:ui"
import "gallery:catalog"

modes := [?]cstring{"Draft","Review","Approved","Blocked"}
copy := [?]cstring{"The first draft is ready.","Can you review the changes?","The changes are approved.","I need access to the file."}
icons := [?]cstring{"doc","eye","checkmark.circle","lock"}
inks := [?]ui.Ink{.Muted,.Accent,.Success,.Danger}

story :: proc() -> catalog.Example {
    return {"Messages","bubble.left.and.bubble.right","A conversation with a decision that stays in context.",.Chat,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    b := ui.center(r.preview,min(r.preview.w-64,460),206)
    i := s.variant
    if s.trigger!=0 && i!=3 { i = min(i+1,2) }
    ui.fill(c,{b.x+b.w-294,b.y,294,42},.Raised,ui.BUBBLE_RADIUS,.Round)
    ui.label(c,{b.x+b.w-294,b.y,294,42},"Where are we on the release notes?",.Body,.Text,.Center)
    ui.effect(c,{b.x-8,b.y+60,56,56},.Orb,s.palette,i,f32(s.amount)/100)
    ui.label(c,{b.x+52,b.y+66,256,22},"Luna",.Label)
    ui.label(c,{b.x+52,b.y+91,b.w-52,24},copy[i])
    if s.toggle != 0 {
        ui.stroke(c,{b.x+52,b.y+132,b.w-52,62})
        ui.symbol(c,{b.x+62,b.y+132,40,62},icons[i],inks[i],18)
        ui.label(c,{b.x+109,b.y+132,156,62},"Release notes",.Label)
        ui.label(c,{b.x+b.w-112,b.y+132,94,62},modes[i],.Label,inks[i],.Right)
    }
    if s.toggle!=0 && s.variant!=2 {
        b.y += 217
        title:cstring = i==3 ? (s.trigger==1 ? "Access requested" : "Request access") :
            s.trigger==1 ? "Undo" : i==1 ? "Approve" : "Ask for review"
        ui.button(c,catalog.Action.Trigger,{b.x+b.w-162,b.y,162,ui.BUTTON_MD},title,.Secondary,disabled=i==3 && s.trigger!=0)
    }
    catalog.settings(c,r,s,"Avatar intensity","Show attachment")
    for _,j in modes {
        tile := catalog.variant(c,r,s,modes[:],j)
        ui.symbol(c,tile,icons[j],inks[j],26)
    }
}
