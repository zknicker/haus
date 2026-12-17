package selection
import "gallery:ui"
styles := [?]cstring{"Switch","Checkbox","Radio"}
icons := [?]cstring{"switch.2","checkmark.square","circle.inset.filled"}

story :: proc() -> ui.Example {
    return {"Selection","switch.2","Binary preferences and mutually exclusive choices.",.Controls,draw}
}
draw :: proc(c:^ui.Canvas,r:ui.Regions,s:ui.State) {
    b := ui.center(r.preview,224+f32(s.size)*38,40)
    on := s.trigger == 0
    if s.variant == 0 {
        ui.switcher(c,b,"Agent notifications",s.toggle != 0,0.8+f32(s.size)*0.2)
    } else if s.variant == 1 {
        ui.symbol(c,{b.x,b.y,26,40},s.toggle != 0 ? "checkmark.square.fill" : "square",.Accent,16+f32(s.size)*4)
        ui.label(c,{b.x+35,b.y,b.w-35,40},"Agent notifications")
        ui.target(c,b,"Agent notifications",.Toggle)
    } else {
        names := [?]cstring{"All activity","Mentions"}
        for name,i in names {
            row := ui.columns(b,i,2)
            active := (i == 0) == on
            ui.symbol(c,{row.x,b.y,24,40},active ? "circle.inset.filled" : "circle",s.toggle != 0 ? .Accent : .Muted,13+f32(s.size)*3)
            ui.label(c,{row.x+28,b.y,row.w-28,40},name,.Body,s.toggle != 0 ? .Text : .Muted)
            if s.toggle != 0 && !active { ui.target(c,row,name,.Trigger) }
        }
    }
    ui.options(c,r,s,s.variant == 2 ? "Enabled" : "Selected",styles[:])
    for _,i in styles {
        tile := ui.variant(c,r,s,styles[:],i)
        ui.symbol(c,tile,icons[i],.Accent,25)
    }
}
