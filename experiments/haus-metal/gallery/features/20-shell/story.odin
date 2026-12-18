package feature_20_shell
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
layouts := [?]cstring{"Conversation","Split view"}
icons := [?]cstring{"bubble.left.and.bubble.right","rectangle.split.2x1"}
titles := [?]cstring{"Blippy","product","Launch"}
marks := [?]cstring{"person.crop.circle","number","checklist"}
closes := [?]cstring{"Close Blippy","Close product","Close Launch"}
openers := [?]cstring{"Open Blippy","Open product","Open Launch"}

story :: proc() -> catalog.Example {
    return {"App shell","macwindow","Keep a draft across tabs, reorder favorites or open the brief beside chat.",.Shell,draw}
}

draw :: proc(c:^ui.Canvas,r:catalog.Regions,s:catalog.State) {
    catalog.variants(c,r,s,layouts[:],icons[:])
    b := ui.inset(r.preview,6)
    split := (s.variant==1) != (s.trigger!=0)
    if s.toggle!=0 {
        width := clamp(b.w*0.23,208,264)
        sidebar(c,{b.x,b.y,width,b.h},s)
        b.x += width+6
        b.w -= width+6
    }
    tabs(c,{b.x,b.y,b.w,44},s,split)
    stage := ui.box(b.x,b.y+46,b.w,b.h-46)
    if split {
        edge := ui.split(c,stage,f32(s.split),268,A.Split)
        brief(c,{edge+6,stage.y,stage.x+stage.w-edge-6,stage.h},s)
        stage.w = edge-6-stage.x
    }
    ui.card(c,stage,ui.SHELL_RADIUS,.Surface,.Round)
    switch s.selection {
    case 0:
        local := s
        local.variant = 1
        local.toggle = 1
        pane := r
        pane.preview = stage
        catalog.chat(c,pane,local,embedded=true)
    case 1:
        d := ui.inset(stage,18)
        ui.label(c,{d.x,d.y,d.w,32},"# product",.Heading)
        ui.separator(c,d,44)
        ui.label(c,{d.x,d.y+64,d.w,24},"Pinned",.Label,.Muted)
        ui.list_row(c,{d.x,d.y+96,d.w,40},"Launch checklist","checklist",A.Open_Tab,2,false)
        ui.list_row(c,{d.x,d.y+140,d.w,40},"Chat with Blippy","bubble.left",A.Open_Tab,0,false)
    case 2:
        checklist(c,ui.inset(stage,18),s)
    }
}

sidebar :: proc(c:^ui.Canvas,b:ui.Box,s:catalog.State) {
    ui.photo(c,{b.x+10,b.y+8,28,28},"owner",ui.identity_radius(28))
    ui.label(c,{b.x+50,b.y+6,b.w-60,30},"Dev Server",.Label)
    plus := ui.sidebar_search(c,{b.x,b.y+44,b.w,ui.SIDEBAR_HEADER},A.Menu,i32(A.Open_Tab))
    for name,i in titles { ui.menu_item(c,name,A.Open_Tab,i32(i),s.selection==i32(i)) }
    ui.sidebar_new(c,plus,A.Menu)
    ui.menu_header(c,"Open tab")
    for name,i in titles { ui.menu_item(c,name,A.Open_Tab,i32(i)) }
    ui.label(c,{b.x+12,b.y+104,b.w-24,24},"Favorites",.Caption,.Muted)
    open := catalog.open_tabs(s)
    for id,i in s.sorting.rows {
        row := ui.box(b.x+4,b.y+134+40*f32(i),b.w-8,36)
        active := s.selection==id
        ui.mark_row(c,row,active,s.sorting.lifted==id)
        mark := ui.box(row.x+8,row.y+6,24,24)
        if id==0 { ui.photo(c,mark,"blippy",ui.identity_radius(24)) }
        else { ui.symbol(c,mark,marks[id],.Muted,15) }
        ui.label(c,{row.x+42,row.y,row.w-54,row.h},titles[id],active ? .Label : .Detail)
        ui.target(c,row,openers[id],A.Open_Tab,id,.Movable,active)
        ui.menu_item(c,"Open",A.Open_Tab,id)
        if open & (1<<u32(id))!=0 && open & (open-1)!=0 { ui.menu_item(c,"Close tab",A.Close_Tab,id) }
    }
}

tabs :: proc(c:^ui.Canvas,b:ui.Box,s:catalog.State,split:bool) {
    ui.icon_button(c,{b.x+4,b.y+4,36,36},"Toggle sidebar","sidebar.left",A.Toggle,role=.Switch,selected=s.toggle!=0)
    open := catalog.open_tabs(s)
    count := 0
    for _,i in titles { if open & (1<<uint(i)) != 0 { count += 1 } }
    x := b.x+48
    width := min(f32(ui.TAB_WIDTH),(b.w-98)/f32(max(1,count))-ui.TAB_GAP)
    for name,i in titles {
        if open & (1<<uint(i)) == 0 { continue }
        ui.tab(c,{x,b.y+(b.h-ui.TAB_HEIGHT)/2,width,ui.TAB_HEIGHT},name,marks[i],A.Select,A.Close_Tab,
            i32(i),s.selection==i32(i),count>1,close_name=closes[i],portrait=i==0 ? "blippy" : nil)
        ui.menu_item(c,"Select",A.Select,i32(i))
        if count>1 { ui.menu_item(c,"Close tab",A.Close_Tab,i32(i)) }
        x += width+ui.TAB_GAP
    }
    ui.icon_button(c,{b.x+b.w-40,b.y+4,36,36},"Split panes","rectangle.split.2x1",A.Trigger,role=.Switch,selected=split)
}

checklist :: proc(c:^ui.Canvas,b:ui.Box,s:catalog.State) {
    ui.label(c,{b.x,b.y,b.w,32},"Launch checklist",.Heading)
    ui.separator(c,b,44)
    steps := [?]cstring{"Check the build","Review the copy","Share with Tiny"}
    for name,i in steps {
        bit := i32(16)<<uint(i)
        ui.choice(c,{b.x,b.y+60+f32(i)*44,b.w,36},name,A.Flag,bit,catalog.flag(s,bit))
    }
    ui.button(c,A.Open_Tab,{b.x,b.y+212,160,ui.BUTTON_MD},"Chat with Blippy",.Secondary,value=0)
}

brief :: proc(c:^ui.Canvas,area:ui.Box,s:catalog.State) {
    ui.card(c,area,ui.SHELL_RADIUS,.Surface,.Round)
    b := ui.inset(area,16)
    ui.symbol(c,{b.x,b.y,20,32},"doc.text",.Muted,15)
    ui.label(c,{b.x+28,b.y,b.w-68,32},"Brief.md",.Label)
    ui.icon_button(c,{b.x+b.w-32,b.y,32,32},"Close brief","xmark",A.Trigger,1)
    ui.separator(c,b,44)
    ui.label(c,{b.x,b.y+62,b.w,32},"Sidebar refresh",.Heading)
    ui.label(c,{b.x,b.y+104,b.w,22},"Ship unread badges first.",.Body)
    ui.label(c,{b.x,b.y+128,b.w,22},"Keep pinned chats in place.",.Body)
    done := (s.flags & 112)==112
    ui.chip(c,{b.x,b.y+178,126,26},done ? "Ready" : "In review",done ? .Success : .Warning)
    ui.button(c,A.Open_Tab,{b.x,b.y+232,168,ui.BUTTON_MD},"Open checklist",.Secondary,value=2)
}
