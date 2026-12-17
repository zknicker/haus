package feature_26_settings
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Appearance","Notifications","Shortcuts"}
icons := [?]cstring{"circle.lefthalf.filled","bell","keyboard"}
appearance := [?]cstring{"Mode","Text size","Animation"}
sizes := [?]cstring{"Small","Default","Large","Larger"}
notifications := [?]cstring{"Allow notifications","Play sound","Show unread badges"}
shortcuts := [?]cstring{"Find component","Reset example","Change theme"}
keys := [?]cstring{"⌘ K","⌘ R","⌘ D"}

story :: proc() -> catalog.Example {
    return {"Settings","gearshape","Change appearance, notification and keyboard preferences in place.",.Workspace,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    p := catalog.inspector(c,r,s,names[:],"Settings")
    catalog.hint(c,p,"⌘D","Theme")
    catalog.hint(c,p,"⌘R","Reset controls",1)
    b := ui.center(r.preview,min(f32(480),r.preview.w-36),280)
    ui.label(c,{b.x,b.y,b.w,30},names[s.variant],.Subtitle)
    body := ui.box(b.x,b.y+50,b.w,210)
    ui.card(c,body)
    for i in 0..<3 {
        row := ui.box(b.x+17,body.y+f32(i)*70,b.w-34,70)
        if i>0 { ui.separator(c,row,0) }
        if s.variant==0 {
            ui.label(c,{row.x,row.y,142,70},appearance[i],.Label)
            if i==0 {
                ui.button(c,A.Theme,{row.x+row.w-128,row.y+20,128,30},s.light==1 ? "Use dark" : "Use light",.Secondary)
            } else if i==1 {
                picker := ui.box(row.x+row.w-156,row.y+18,156,34)
                ui.picker(c,picker,"Text scale",sizes[s.type_size+1],A.Menu,9)
                for name,j in sizes { ui.menu_item(c,name,A.Type_Size,i32(j)-1,s.type_size==i32(j)-1) }
            } else {
                ui.button(c,A.Pause,{row.x+row.w-128,row.y+20,128,30},s.paused==0 ? "Pause effects" : "Play effects",.Secondary,value=1)
            }
        } else if s.variant==1 {
            bit := i32(1)<<uint(i)
            ui.switcher(c,A.Flag,row,notifications[i],!catalog.flag(s,bit),value=bit)
        } else {
            ui.label(c,{row.x,row.y,206,70},shortcuts[i],.Detail)
            ui.key(c,{row.x+row.w-66,row.y+23,66,24},keys[i])
        }
    }
}
