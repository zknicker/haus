package agent_status
import "kit:ui"
import "gallery:catalog"

story :: proc() -> catalog.Example {
    return {"Agent status","person.2","One activity state shared by the directory and its compact indicator.",.Agents,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    names := [?]cstring{"Luna","Rowan","Sage"}
    roles := [?]cstring{"Product design","Engineering","Research"}
    list := ui.center(r.preview,min(444,r.preview.w-64),240)
    for name,i in names {
        y := list.y+f32(i)*80
        if i != 0 { ui.fill(c,{list.x+10,y,list.w-20,1},.Line) }
        activity := ui.Activity((s.variant+i32(i))%4)
        ui.agent_row(c,{list.x,y,list.w,80},name,roles[i],activity,s.toggle == 0,(s.palette+i32(i))%5)
    }
    b := ui.inset(r.inspector,20)
    ui.label(c,{b.x,b.y,b.w,24},"Avatar material",.Label)
    ui.palette(c,catalog.Action.Palette,{b.x,b.y+36,b.w,36},s.palette)
    ui.switcher(c,catalog.Action.Toggle,{b.x,b.y+100,b.w,40},"Show labels",s.toggle != 0)
    for _,i in ui.activity_labels {
        tile := catalog.variant(c,r,s,ui.activity_labels[:],int(i))
        ui.status(c,tile,ui.Activity(i),true)
    }
}
