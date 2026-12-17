package feature_43_search
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Command","Search","Mention","Autocomplete"}
icons := [?]cstring{"command","magnifyingglass","at","text.cursor"}
commands := [?]cstring{"Home","Inbox","Work","Drive","Activity"}
marks := [?]cstring{"house","tray","checklist","folder","waveform.path.ecg"}
people := [?]cstring{"Blippy","Tiny","Rowan","Luna","Sage"}
projects := [?]cstring{"all","product","design","planning","automations"}

story :: proc() -> catalog.Example {
    return {"Search & commands","magnifyingglass","Filter results, move with the arrow keys and select with Return.",.Controls,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    p := catalog.inspector(c,r,s,names[:],"Search type")
    catalog.hint(c,p,"↑ ↓","Move")
    catalog.hint(c,p,"↩","Select",1)
    catalog.hint(c,p,"Esc","Clear",2)
    b := ui.center(r.preview,min(f32(456),r.preview.w-48),304)
    ui.card(c,b,14)
    d := ui.inset(b,13)
    prompts := [?]cstring{"Search or run a command…","Find a destination","Mention a Captain","Choose a Project"}
    catalog.edit(c,{d.x,d.y,d.w,38},prompts[s.variant],s.variant==0 ? .Command : .Search,.Search,trailing=28)
    if s.typed > 0 { ui.icon_button(c,{d.x+d.w-35,d.y+3,32,32},"Clear search","xmark.circle.fill",A.Clear,0,.Muted) }
    y := d.y+54
    rows := s.variant==2 ? people[:] : s.variant==3 ? projects[:] : commands[:]
    for name,i in rows {
        ui.candidate(c,name,i32(i))
        if !catalog.matched(s,i) { continue }
        symbol := s.variant==2 ? "person.crop.circle" : s.variant==3 ? "number" : marks[i]
        row := ui.box(d.x,y,d.w,37)
        ui.list_row(c,row,name,symbol,A.Select,i32(i)+1,s.selection==i32(i)+1)
        y += 39
    }
    if y==d.y+54 { ui.empty(c,d,"magnifyingglass","No results","Try another search.") }
    ui.separator(c,d,d.h-35)
    if s.selection > 0 {
        ui.label(c,{d.x+6,d.y+d.h-27,94,24},"Selected",.Detail,.Muted)
        ui.label(c,{d.x+93,d.y+d.h-27,d.w-100,24},rows[s.selection-1],.Label)
    } else {
        ui.key(c,{d.x+4,d.y+d.h-25,47,22},"Return")
        ui.label(c,{d.x+59,d.y+d.h-25,122,22},"Select",.Detail,.Muted)
    }
}
