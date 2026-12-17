package feature_22_tabs
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Single pane","Split view","Browser"}
icons := [?]cstring{"rectangle","rectangle.split.2x1","globe"}
tabs := [?]cstring{"Blippy","product","Home","New tab"}
marks := [?]cstring{"person.crop.circle","number","house","globe"}
closes := [?]cstring{"Close Blippy","Close product","Close Home","Close new tab"}

story :: proc() -> catalog.Example {
    return {"Workspace tabs","rectangle.split.2x1","Open a new tab, close it or return to a conversation.",.Workspace,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    p := catalog.inspector(c,r,s,names[:],"Layout")
    catalog.hint(c,p,"← →","Change tab")
    catalog.hint(c,p,"⌃↩","Tab menu",1)
    if s.variant != 0 { catalog.hint(c,p,"← →","Resize divider",2) }
    b := ui.center(r.preview,r.preview.w-40,302)
    ui.fill(c,b,.Base,16,.Round)
    base := s.variant==0 ? 1 : 7
    available := base | (s.step!=0 ? 8 : 0)
    open := available &~ int(s.flags)
    if available != open {
        ui.button(c,A.Menu,{p.x,p.y+112,p.w,ui.BUTTON_MD},"Reopen tab",.Secondary)
        for name,i in tabs { if catalog.flag(s,1<<uint(i)) { ui.menu_item(c,name,A.Open_Tab,i32(i)) } }
    }
    count,active := 0,-1
    for _,i in tabs {
        if open & (1<<uint(i)) == 0 { continue }
        // A closed selection leaves the next tab active, or its predecessor at the right edge.
        if active < int(s.selection) { active=i }
        count += 1
    }
    x, y := b.x+10,b.y+8
    width := min(f32(ui.TAB_WIDTH),(b.w-50)/f32(max(1,count))-ui.TAB_GAP)
    for name,i in tabs {
        if open & (1<<uint(i)) == 0 { continue }
        slot := ui.box(x,y,width,ui.TAB_HEIGHT)
        ui.tab(c,slot,name,marks[i],A.Select,A.Close_Tab,i32(i),active==i,true,
            close_name=closes[i],portrait=i==0 ? "blippy" : nil)
        ui.menu_item(c,"Select",A.Select,i32(i))
        ui.menu_item(c,"Close tab",A.Close_Tab,i32(i))
        x += width+ui.TAB_GAP
    }
    ui.icon_button(c,{x,y,ui.TAB_HEIGHT,ui.TAB_HEIGHT},"New tab","plus",A.Open_Tab,3,.Muted,enabled=active!=3)
    panes := s.variant == 0 ? 1 : 2
    area := ui.box(b.x+8,b.y+44,b.w-16,b.h-52)
    split := panes==2 ? ui.split(c,area,f32(s.split),156,A.Split) : area.x+area.w+6
    for i in 0..<panes {
        x = i==0 ? area.x : split+6
        end := i==0 ? split-6 : area.x+area.w
        pane := ui.box(x,area.y,end-x,area.h)
        ui.card(c,pane,ui.SHELL_RADIUS,curve=.Round)
        if i!=0 {
            ui.empty(c,pane,s.variant==1 ? "doc.text" : "globe",s.variant==1 ? "Brief.pdf" : "haus.chat","Right pane")
        } else if active < 0 {
            ui.button(c,A.Open_Tab,ui.center(pane,134,ui.BUTTON_MD),"Open Blippy",.Secondary)
        } else if active==0 {
            ui.photo(c,ui.center(pane,56,56,-16),"blippy",ui.identity_radius(56))
            ui.label(c,ui.center(pane,132,26,34),"Blippy",.Subtitle,.Text,.Center)
        } else if active==3 {
            ui.button(c,A.Open_Tab,ui.center(pane,146,ui.BUTTON_MD),"Return to Blippy",.Secondary)
        } else {
            ui.empty(c,pane,marks[active],tabs[active],"Active tab")
        }
    }
}
