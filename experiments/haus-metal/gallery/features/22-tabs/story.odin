package feature_22_tabs
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Single pane","Split view","Browser"}
icons := [?]cstring{"rectangle","rectangle.split.2x1","globe"}
tabs := [?]cstring{"Home","product","Drive"}
marks := [?]cstring{"house","number","folder"}
close_names := [?]cstring{"Close Home","Close product","Close Drive"}

story :: proc() -> catalog.Example {
    return {"Workspace tabs","rectangle.split.2x1","Select a tab, close it or reopen it beside a second pane.",.Workspace,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    p := catalog.inspector(c,r,s,names[:],"Layout")
    catalog.hint(c,p,"← →","Change tab")
    catalog.hint(c,p,"⌃↩","Tab menu",1)
    if s.variant != 0 { catalog.hint(c,p,"← →","Resize divider",2) }
    b := ui.center(r.preview,r.preview.w-40,302)
    ui.fill(c,b,.Base,18)
    count := 0
    for _,i in tabs { if !catalog.flag(s,1<<uint(i)) { count += 1 } }
    active := s.selection
    if catalog.flag(s,1<<u32(active)) {
        for _,i in tabs { if !catalog.flag(s,1<<uint(i)) { active = i32(i); break } }
    }
    j := 0
    for name,i in tabs {
        bit := i32(1)<<uint(i)
        if catalog.flag(s,bit) { continue }
        slot := ui.columns({b.x+10,b.y+10,b.w-62,34},j,count,2)
        ui.tab(c,slot,name,marks[i],A.Select,A.Close_Tab,i32(i),active==i32(i),count>1,close_name=close_names[i])
        ui.menu_item(c,"Select",A.Select,i32(i))
        if count>1 { ui.menu_item(c,"Close tab",A.Close_Tab,i32(i)) }
        j += 1
    }
    ui.icon_button(c,{b.x+b.w-44,b.y+10,34,34},"Reopen tab","plus",A.Menu,0,.Muted,count<3,.Popup)
    if count < 3 {
        for name,i in tabs { if catalog.flag(s,1<<uint(i)) { ui.menu_item(c,name,A.Flag,1<<uint(i)) } }
    }
    panes := s.variant == 0 ? 1 : 2
    area := ui.box(b.x+8,b.y+52,b.w-16,b.h-60)
    split := panes==2 ? ui.split(c,area,f32(s.split),156,A.Split) : area.x+area.w+6
    for i in 0..<panes {
        x := i==0 ? area.x : split+6
        end := i==0 ? split-6 : area.x+area.w
        pane := ui.box(x,area.y,end-x,area.h)
        ui.card(c,pane,13)
        ui.empty(c,pane,i==0 ? marks[active] : s.variant==1 ? "doc.text" : "globe",
            i==0 ? tabs[active] : s.variant==1 ? "Brief.pdf" : "haus.chat",i==0 ? "Active tab" : "Right pane")
    }
}
