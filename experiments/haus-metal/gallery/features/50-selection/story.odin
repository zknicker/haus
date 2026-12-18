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
        ui.switcher(c,catalog.Action.Toggle,b,"Notify when needed",s.toggle != 0,ui.Switch_Size(s.size),value=1)
    } else if s.variant == 1 {
        checkouts(c,ui.center(r.preview,376,224),s,scale)
    } else {
        if s.toggle != 0 { ui.fill(c,ui.inset(b,-9),.Raised,14) }
        names := [?]cstring{"All activity","Mentions"}
        for name,i in names {
            ui.choice(c,ui.columns(b,i,2),name,catalog.Action.Select,i32(i),s.selection == i32(i),true,scale)
        }
    }
    toggle := s.variant == 2 ? cstring("Group background") : s.variant == 1 ? "Allow changes" : "Selected"
    catalog.options(c,r,s,toggle,styles[:])
    icons := [?]cstring{"switch.2","checkmark.square","circle.inset.filled"}
    for _,i in styles {
        tile := catalog.variant(c,r,s,styles[:],i)
        ui.symbol(c,tile,icons[i],.Text,25)
    }
}

checkouts :: proc(c:^ui.Canvas,b:ui.Box,s:catalog.State,scale:f32) {
    repositories := [?]cstring{"zknicker/grotto","zknicker/agents","team/design-system"}
    details := [?]cstring{"grotto","agents · New to Haus","design-system · Already linked"}
    ui.label(c,{b.x,b.y,b.w,29},"Checkouts in ~/Programming",.Subtitle)
    for repo,i in repositories {
        bit := i32(1)<<u32(i)
        row := ui.box(b.x,b.y+46+f32(i)*55,b.w,46)
        ui.checkbox(c,row,repo,details[i],catalog.Action.Flag,bit,catalog.flag(s,bit),s.toggle!=0 && i<2,scale)
    }
}
