package feature_28_activity
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Recent","Working","Failed"}
icons := [?]cstring{"clock","bolt","exclamationmark.triangle"}
people := [?]cstring{"All Captains","Blippy","Tiny"}
jobs := [?]cstring{"Investigate duplicate alerts","Review the sidebar","Run the upload check"}
subtitles := [?]cstring{"Tiny · Working","Blippy · Completed in 43s","Tiny · Failed"}
summary := [?]cstring{"Comparing delivery logs","No changes requested","The Device went offline."}

story :: proc() -> catalog.Example {
    return {"Activity","waveform.path.ecg","Filter by Captain and expand a run to inspect its outcome.",.Workspace,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    p := catalog.inspector(c,r,s,names[:],"Status")
    catalog.hint(c,p,"↩","Show details")
    b := ui.center(r.preview,min(f32(456),r.preview.w-40),364)
    ui.label(c,{b.x,b.y,b.w-162,34},"Activity",.Subtitle)
    catalog.select_menu(c,{b.x+b.w-154,b.y,154,34},"Captain filter",people[:],s.selection,.Select)
    y := b.y+60
    for title,i in jobs {
        actor := i==1 ? 1 : 2
        if s.selection!=0 && s.selection!=i32(actor) || s.variant==1 && i!=0 || s.variant==2 && i!=2 { continue }
        expanded := s.order==i32(i)+1
        row := ui.box(b.x,y,b.w,61)
        ui.photo(c,{row.x+4,y+15,30,30},actor==1 ? "blippy" : "tiny",ui.identity_radius(30))
        ui.label(c,{row.x+48,y+7,row.w-96,23},title,.Label)
        ui.label(c,{row.x+48,y+31,row.w-96,23},subtitles[i],.Detail,i==2 ? .Danger_Text : .Muted)
        if i==0 { ui.effect(c,{row.x+row.w-90,y+23,36,14},.Thinking) }
        ui.symbol(c,{b.x+b.w-32,y,32,61},expanded ? "chevron.down" : "chevron.right",.Muted,12)
        ui.target(c,row,title,A.Order,expanded ? 0 : i32(i)+1,.Disclosure,expanded,key=i32(i)+1)
        y += 63
        if expanded {
            ui.fill(c,{b.x+42,y+2,b.w-42,63},.Secondary,12)
            ui.item(c,{b.x+54,y+3,b.w-58,60},people[actor],summary[i])
            y += 78
        }
        ui.separator(c,b,y-b.y)
    }
    if y==b.y+60 { ui.empty(c,b,"waveform.path.ecg","No runs","Choose another Captain or status.") }
}
