package selection
import "kit:ui"
import "gallery:catalog"

styles := [?]cstring{"Switch","Checkbox","Radio"}

story :: proc() -> catalog.Example {
    return {"Selection","switch.2","Binary preferences and mutually exclusive choices.",.Controls,draw}
}

draw :: proc(c:^ui.Canvas,r:catalog.Regions,s:catalog.State) {
    b := ui.center(r.preview,260,40)
    scale := 0.85+f32(s.size)*0.15
    if s.variant == 0 {
        ui.switcher(c,catalog.Action.Toggle,b,"Agent notifications",s.toggle != 0,scale)
    } else if s.variant == 1 {
        ui.choice(c,b,"Agent notifications",catalog.Action.Toggle,0,s.toggle != 0,scale=scale)
    } else {
        if s.toggle != 0 { ui.fill(c,ui.inset(b,-9),.Raised,14) }
        names := [?]cstring{"All activity","Mentions"}
        for name,i in names {
            ui.choice(c,ui.columns(b,i,2),name,catalog.Action.Select,i32(i),s.selection == i32(i),true,scale)
        }
    }
    catalog.options(c,r,s,s.variant == 2 ? "Group background" : "Selected",styles[:])
    icons := [?]cstring{"switch.2","checkmark.square","circle.inset.filled"}
    for _,i in styles {
        tile := catalog.variant(c,r,s,styles[:],i)
        ui.symbol(c,tile,icons[i],.Text,25)
    }
}
