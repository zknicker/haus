package message
import "kit:ui"
import "gallery:catalog"

modes := [?]cstring{"Draft","Review","Approved","Blocked"}
copy := [?]cstring{"The first draft is ready.","Can you review the changes?","The changes are approved.","I need access to the file."}
icons := [?]cstring{"doc","eye","checkmark.circle","lock"}
inks := [?]ui.Ink{.Muted,.Accent,.Success,.Danger}

story :: proc() -> catalog.Example {
    return {"Messages","bubble.left.and.bubble.right","A conversation with a decision that stays in context.",.Agents,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    b := ui.center(r.preview,min(r.preview.w-64,460),206)
    i := s.variant
    ui.fill(c,{b.x+b.w-259,b.y,259,42},.Raised,16)
    ui.label(c,{b.x+b.w-259,b.y,259,42},"Where are we on the release notes?",.Body,.Text,.Center)
    ui.effect(c,{b.x-8,b.y+60,56,56},.Orb,s.palette,i,f32(s.amount)/100)
    ui.label(c,{b.x+52,b.y+66,256,22},"Luna",.Label)
    ui.label(c,{b.x+52,b.y+91,b.w-52,24},copy[i])
    if s.toggle != 0 {
        ui.stroke(c,{b.x+52,b.y+132,b.w-52,62})
        ui.symbol(c,{b.x+62,b.y+132,40,62},icons[i],inks[i],18)
        ui.label(c,{b.x+109,b.y+132,156,62},"Release notes",.Label)
        ui.label(c,{b.x+b.w-112,b.y+132,94,62},modes[i],.Label,inks[i],.Right)
    }
    catalog.settings(c,r,s,"Avatar intensity","Show attachment")
    for _,j in modes {
        tile := catalog.variant(c,r,s,modes[:],j)
        ui.symbol(c,tile,icons[j],inks[j],26)
    }
}
