package feature_43_search
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Command","Search","Mention","Autocomplete"}
icons := [?]cstring{"command","magnifyingglass","at","text.cursor"}
commands := [?]cstring{"Home","Inbox","Work","Drive","Activity"}
marks := [?]cstring{"house","tray","checklist","internaldrive","waveform.path.ecg"}
people := [?]cstring{"Blippy","Tiny","Rowan","Luna","Sage"}
projects := [?]cstring{"all","product","design","planning","automations"}
story :: proc() -> catalog.Example {
    return {"Search & commands","magnifyingglass","Filter results, move with the arrow keys and select with Return.",.Navigation,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    p := catalog.inspector(c,r,s,names[:],"Search type")
    catalog.hint(c,p,"↑ ↓","Move")
    catalog.hint(c,p,"↩","Select",1)
    catalog.hint(c,p,"Esc",s.variant==3 ? "Dismiss" : "Clear",2)
    if s.variant==3 { project(c,r,s); return }
    if s.variant==0 { command(c,r,s); return }
    b := ui.center(r.preview,min(f32(456),r.preview.w-48),304)
    ui.card(c,b,ui.RADIUS*3)
    d := ui.inset(b,13)
    prompts := [?]cstring{"","Find a destination","Mention a Captain"}
    catalog.edit(c,{d.x,d.y,d.w,38},prompts[s.variant],.Search,.Search,trailing=28)
    if s.typed > 0 { ui.icon_button(c,{d.x+d.w-35,d.y+3,32,32},"Clear search","xmark",A.Clear,0,.Muted) }
    y := d.y+54
    rows := s.variant==2 ? people[:] : commands[:]
    for name,i in rows {
        ui.candidate(c,name,i32(i))
        if !catalog.matched(s,i) { continue }
        symbol := s.variant==2 ? "person.crop.circle" : marks[i]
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

// Haus Command: 576pt dialog, one 43pt search line, Navigation results, Return/Esc footer.
command :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    shortcuts := [?]cstring{nil,"⌥⌘1","⌥⌘2","⌥⌘4",nil}
    first, count := 0, 0
    for name,i in commands {
        ui.candidate(c,name,i32(i))
        if !catalog.matched(s,i) { continue }
        if count == 0 { first = i+1 }
        count += 1
    }
    list_h := count > 0 ? 32+f32(count)*39 : 132
    b := ui.center(r.preview,min(f32(576),r.preview.w-48),44+list_h+36)
    ui.card(c,b,ui.RADIUS*2)
    // Search line: icon, native editor, and clear share one 43pt row; the frame stays inside the card.
    ui.symbol(c,{b.x+16,b.y,18,43},"magnifyingglass",.Muted,14)
    ui.control_frame(c,{b.x+6,b.y+4,b.w-12,35},A.Edit,8)
    ui.target(c,{b.x+42,b.y+7,b.w-(s.typed>0 ? 90 : 56),29},"Search or run a command…",A.Edit,
        i32(catalog.Input.Command),.Search,radius=5)
    if s.typed > 0 { ui.icon_button(c,{b.x+b.w-42,b.y+7,28,28},"Clear search","xmark",A.Clear,0,.Muted) }
    ui.separator(c,b,43)
    // Keyboard order wins, then the committed result, then the first filtered row while typing.
    lit := s.order > 0 ? s.order : s.selection > 0 ? s.selection : s.typed > 0 ? i32(first) : 0
    if count > 0 { ui.label(c,{b.x+16,b.y+48,b.w-32,22},"Navigation",.Caption,.Muted) }
    y := b.y+72
    for name,i in commands {
        if !catalog.matched(s,i) { continue }
        row := ui.box(b.x+8,y,b.w-16,37)
        ui.list_row(c,row,name,marks[i],A.Select,i32(i)+1,lit==i32(i)+1,trailing=shortcuts[i]==nil ? 0 : 64)
        if s.typed > 0 && lit==i32(i)+1 { ui.stroke(c,row,.Outline,ui.BUTTON_RADIUS) }
        if shortcuts[i] != nil { ui.label(c,{row.x+row.w-72,y,64,37},shortcuts[i],.Detail,.Muted,.Right) }
        y += 39
    }
    if count == 0 { ui.empty(c,{b.x,b.y+44,b.w,list_h},"magnifyingglass","No results","Try another search.") }
    f := b.y+b.h-29
    ui.separator(c,b,b.h-36)
    if s.selection > 0 {
        ui.label(c,{b.x+16,f,70,22},"Selected",.Detail,.Muted)
        ui.label(c,{b.x+86,f,b.w-190,22},commands[s.selection-1],.Label)
    } else {
        ui.key(c,{b.x+16,f,47,22},"Return")
        ui.label(c,{b.x+71,f,60,22},"Run",.Detail,.Muted)
    }
    ui.key(c,{b.x+b.w-94,f,34,22},"Esc")
    ui.label(c,{b.x+b.w-54,f,44,22},s.typed>0 ? "Clear" : "Close",.Detail,.Muted)
}

project :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    b := ui.center(r.preview,290,38)
    if s.sent>0 {
        ui.label(c,{b.x,b.y-34,b.w,24},"Project created",.Label,.Muted)
        ui.value(c,b,"submitted",0,.Subtitle)
        ui.button(c,A.Reset,{b.x,b.y+54,96,ui.BUTTON_MD},"Start over",.Secondary)
        return
    }
    ui.label(c,{b.x,b.y-30,b.w,23},"Project",.Label)
    catalog.select_menu(c,b,"Choose a Project",projects[:],s.project,.Project,"number")
    ui.menu_separator(c)
    ui.menu_item(c,"New project",A.Panel,1)
    if s.panel==0 { return }
    d := catalog.dialog(c,r,"New project",404,200)
    ui.label(c,{d.x,d.y,d.w,28},"New project",.Subtitle)
    catalog.edit(c,{d.x,d.y+47,d.w,40},"Project name",.Field)
    ui.button(c,A.Panel,{d.x+d.w-196,d.y+d.h-33,90,32},"Cancel",.Secondary)
    catalog.submit(c,{d.x+d.w-98,d.y+d.h-33,98,32},"Create",s.typed>0)
}
