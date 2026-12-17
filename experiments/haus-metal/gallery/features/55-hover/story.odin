package feature_55_hover
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Captains","Projects","Tasks"}
icons := [?]cstring{"person.2","number","checklist"}
agents := [?]cstring{"Blippy","Tiny","Zach"}
photos := [?]cstring{"blippy","tiny","owner"}
roles := [?]cstring{"Product design · Studio Mac","Engineering · Cloud","Server owner"}
projects := [?]cstring{"all","product","design"}
topics := [?]cstring{"5 members","3 members","2 members"}
tasks := [?]cstring{"Fix badge","Test uploads","Review app"}
status := [?]cstring{"In progress","Waiting","Done"}

story :: proc() -> catalog.Example {
    return {"Hover cards","rectangle.inset.filled.and.person.filled","Hover or focus a reference to preview it. Click to keep it open.",.Content,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    p := catalog.inspector(c,r,s,names[:],"Reference")
    catalog.hint(c,p,"Tab","Preview")
    catalog.hint(c,p,"Space","Keep open",1)
    catalog.hint(c,p,"⌃↩","Copy name",2)
    rows := s.variant==0 ? agents[:] : s.variant==1 ? projects[:] : tasks[:]
    details := s.variant==0 ? roles[:] : s.variant==1 ? topics[:] : status[:]
    b := ui.center(r.preview,min(f32(462),r.preview.w-44),202)
    ui.label(c,{b.x,b.y,168,24},names[s.variant],.Label,.Muted)
    for name,i in rows {
        row := ui.box(b.x,b.y+33+f32(i)*48,169,40)
        chosen := s.selection == i32(i)+1
        ui.mark_row(c,row,chosen,false)
        mark := ui.box(row.x+6,row.y+7,26,26)
        if s.variant==0 { ui.photo(c,mark,photos[i],ui.identity_radius(mark.h)) }
        else { ui.identity(c,mark,icons[s.variant],.Accent) }
        ui.label(c,{row.x+42,row.y,row.w-48,40},name,.Detail)
        ui.target(c,row,name,A.Peek,i32(i)+1,.Row,chosen)
        ui.menu_item(c,chosen ? "Dismiss" : "Keep open",A.Peek,i32(i)+1)
        ui.menu_item(c,"Copy name",A.Copy)
    }
    active := s.selection != 0 ? s.selection : s.preview
    if active==0 { return }
    i := active-1
    card := ui.box(b.x+185,b.y+10,b.w-185,185)
    ui.card(c,card,ui.RADIUS*2)
    d := ui.inset(card,18)
    mark := ui.box(d.x,d.y,46,46)
    if s.variant==0 { ui.photo(c,mark,photos[i],ui.identity_radius(mark.h)) }
    else { ui.identity(c,mark,icons[s.variant],.Accent) }
    if s.selection!=0 { ui.icon_button(c,{d.x+d.w-30,d.y,30,30},"Dismiss preview","xmark",A.Peek,active,.Muted) }
    ui.label(c,{d.x,d.y+54,d.w,27},rows[i],.Subtitle)
    ui.label(c,{d.x,d.y+84,d.w,22},details[i],.Detail,.Muted)
    if s.variant==0 { ui.chip(c,{d.x,d.y+118,136,25},i==0 ? "Working" : "Available",i==0 ? .Accent : .Success) }
    else { ui.item(c,{d.x,d.y+105,d.w,48},agents[i],"Owner","person",.Neutral) }
}
