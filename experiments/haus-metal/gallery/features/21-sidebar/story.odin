package feature_21_sidebar
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Projects","Captains","Tasks","Workspace"}
icons := [?]cstring{"number","person.2","checklist","sidebar.left"}
projects := [?]cstring{"all","product","design"}
captains := [?]cstring{"Blippy","Tiny","Zach"}
tasks := [?]cstring{"New sidebar","Unread badges","Review colors"}
menus := [?]cstring{"First row menu","Second row menu","Third row menu"}
photos := [?]cstring{"blippy","tiny","owner"}
tones := [?]ui.Tone{.Neutral,.Accent,.Success}

story :: proc() -> catalog.Example {
    return {"Sidebar","sidebar.left","Drag a row, use Space and arrows to reorder or open its context menu.",.Workspace,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    p := catalog.inspector(c,r,s,names[:],"Section")
    if s.variant == 3 {
        catalog.hint(c,p,"← →","Resize sidebar")
        workspace(c,r,s)
        return
    }
    catalog.hint(c,p,"Space","Lift or drop")
    catalog.hint(c,p,"↑ ↓","Reorder",1)
    catalog.hint(c,p,"Esc","Cancel",2)
    catalog.hint(c,p,"⌃↩","Row menu",3)
    list := s.variant == 0 ? projects[:] : s.variant == 1 ? captains[:] : tasks[:]
    b := ui.center(r.preview,min(f32(480),r.preview.w-32),308)
    ui.card(c,b)
    ui.fill(c,{b.x+246,b.y,0.5,b.h},.Outline)
    ui.disclosure(c,{b.x+18,b.y+14,210,32},names[s.variant],A.Trigger,0,s.trigger==0)
    ui.disclosure_body(c,{b.x+6,b.y+46,234,136},A.Trigger,0)
    if s.trigger == 0 {
        for i,j in s.sorting.rows {
            y := b.y+56+f32(j)*40
            row := ui.box(b.x+9,y,228,36)
            active := s.selection == i
            ui.mark_row(c,row,active,s.sorting.lifted==i)
            if s.variant==1 { ui.photo(c,{row.x+5,y+5,26,26},photos[i],8) }
            else { ui.identity(c,{row.x+5,y+5,26,26},s.variant==0 ? "number" : "circle.dotted",tones[i]) }
            ui.label(c,{row.x+39,y,126,36},list[i],active ? .Label : .Detail)
            unread := i!=0 && !catalog.flag(s,i32(1)<<u32(i))
            if unread { ui.badge(c,{row.x+166,y+8,22,20},i+1) }
            ui.target(c,{row.x,y,192,36},list[i],A.Select,i,.Movable,active)
            row_menu(c,i,unread,catalog.flag(s,8<<u32(i)))
            ui.icon_button(c,{row.x+193,y,35,36},menus[i],"ellipsis",A.Menu,i,.Muted,role=.Popup)
            row_menu(c,i,unread,catalog.flag(s,8<<u32(i)))
        }
    }
    d := ui.box(b.x+260,b.y+30,b.w-274,b.h-60)
    id := s.selection
    if s.variant==1 { ui.photo(c,ui.center(d,60,60,-46),photos[id],17) }
    else { ui.identity(c,ui.center(d,50,50,-46),s.variant==0 ? "number" : "checklist",tones[id]) }
    ui.label(c,ui.center(d,d.w,26,17),list[id],.Subtitle,.Text,.Center)
    ui.label(c,ui.center(d,d.w,23,50),catalog.flag(s,8<<u32(id)) ? "Pinned" : "Selected",.Detail,.Muted,.Center)
    if s.copied==1 { ui.chip(c,{b.x+20,b.y+b.h-45,112,24},"Copied",.Success) }
}

row_menu :: proc(c:^ui.Canvas,i:i32,unread,pinned:bool) {
    ui.menu_item(c,"Open",A.Select,i)
    if i!=0 { ui.menu_item(c,unread ? "Mark as read" : "Mark unread",A.Flag,1<<u32(i)) }
    ui.menu_item(c,pinned ? "Unpin" : "Pin",A.Flag,8<<u32(i))
    ui.menu_item(c,"Copy name",A.Copy,0)
}


workspace :: proc(c:^ui.Canvas,r:catalog.Regions,s:catalog.State) {
    b := ui.center(r.preview,r.preview.w-36,250)
    ui.card(c,b,14,.Workspace)
    ui.card(c,{b.x+1,b.y+1,b.w-2,43},12,.Surface)
    open := s.toggle != 0
    ui.icon_button(c,{b.x+8,b.y+6,32,32},"Toggle sidebar","sidebar.left",A.Toggle,role=.Switch,selected=open)
    ui.label(c,{b.x+50,b.y+7,b.w-58,30},"Haus workspace",.Label)
    aside:f32 = 0
    if open {
        width := s.split == 0 ? f32(240) : f32(s.split)-b.x
        aside = clamp(width,208,360)
        side := ui.box(b.x+1,b.y+44,aside-1,b.h-45)
        ui.fill(c,side,.Surface,0)
        ui.push(c,{box=side,kind=.Readout,text="Workspace sidebar",value=i32(aside),role=.Status})
        ui.label(c,{b.x+14,b.y+58,174,24},"Projects",.Label)
        for name,i in projects {
            ui.list_row(c,{b.x+8,b.y+92+f32(i)*35,aside-19,32},name,"number",A.Select,i32(i),s.selection==i32(i))
        }
        divider := b.x+aside
        ui.fill(c,{divider,b.y+44,1,b.h-44},.Outline)
        ui.target(c,{divider-5,b.y+44,11,b.h-44},"Resize sidebar",A.Split,i32(divider),.Splitter,radius=3)
    }
    main := ui.box(b.x+aside+14,b.y+63,b.w-aside-28,b.h-77)
    ui.label(c,{main.x,main.y,main.w,28},projects[s.selection],.Subtitle)
    ui.label(c,{main.x,main.y+46,main.w,25},"Chat history",.Detail,.Muted)
}
