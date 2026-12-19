package ui

#assert(len(reactions) <= 64)

reaction_grid :: proc(c:^Canvas,grid:Box,selected:u64,action:$A) {
    step := min(f32(38),grid.h/8)
    for item,i in reactions {
        cell := columns({grid.x,grid.y+f32(i/6)*step+2,grid.w,step-1},i%6,6,1)
        active := selected & (1<<uint(i)) != 0
        if active { fill(c,cell,.Soft,RADIUS) }
        label(c,cell,item.emoji,.Heading,.Text,.Center)
        target(c,cell,item.name,action,i32(i),.Grid_Cell,active,radius=RADIUS)
    }
}

reaction_picker :: proc(c:^Canvas,area,anchor:Box,selected:u64,action:$A) -> Box {
    gap, padding :: 4, 12
    room := max(anchor.y-area.y,area.y+area.h-anchor.y-anchor.h)
    height := min(f32(350),room-gap-padding)
    panel := popover(c,area,anchor,"Add a reaction",280,height,radius=BUTTON_RADIUS,gap=gap,padding=padding)
    reaction_grid(c,inset(panel,12),selected,action)
    return panel
}

@(private)
quick_reaction :: proc(c:^Canvas,b:Box,selected:u64,i:int,action:$A) {
    item := reactions[i]
    active := selected & (1<<uint(i)) != 0
    if active { fill(c,b,.Soft,BUTTON_RADIUS) }
    label(c,b,item.emoji,b.h>23 ? .Subtitle : .Body,.Text,.Center)
    target(c,b,item.action,action,i32(i),.Button,active,radius=BUTTON_RADIUS)
}

message_toolbar :: proc(c:^Canvas,pill:Box,selected:u64,react,copy,reply:$A,copy_value:i32,can_reply:bool = true,native_copy:bool = false) {
    card(c,pill,pill.h/2,curve=.Round)
    items := [?]int{0,2,4,45}
    for i,j in items { quick_reaction(c,{pill.x+4+f32(j)*23,pill.y+4,22,22},selected,i,react) }
    fill(c,{pill.x+98,pill.y+7,1,16},.Line)
    b := box(pill.x+101,pill.y+4,22,22)
    if native_copy { copy_button(c,b,copy,copy_value) }
    else { icon_button(c,b,"Copy","square.on.square",copy,copy_value,.Muted) }
    if can_reply { icon_button(c,{pill.x+124,pill.y+4,22,22},"Reply","arrowshape.turn.up.left",reply,1,.Muted) }
}

// Context actions follow the Haus message menu. Only offer actions backed by this host.
message_menu :: proc(c:^Canvas,area,origin:Box,selected:u64,react,copy,reply,panel,turn:$A,copy_value:i32,
                    details:bool = false,can_reply:bool = true,link:bool = false,can_react:bool = true) -> Box {
    rows := 1+int(details)+int(can_reply)+int(link)
    top:f32 = can_react ? 43 : 5
    m := popover(c,area,origin,"Message actions",248,top+f32(rows)*27+4,false)
    more := Box{}
    if can_react {
        items := [?]int{0,2,3,16,31,4}
        for i,j in items { quick_reaction(c,{m.x+9+f32(j)*34,m.y+7,28,28},selected,i,react) }
        more = box(m.x+212,m.y+7,28,28)
        icon_button(c,more,"Add reaction","face.smiling",panel,4,.Muted,role=.Popup)
        separator(c,inset(m,6),34)
    }
    choices := [?]struct{enabled:bool,label,icon:cstring,action:A,value:i32}{
        {link,"Copy link","link",copy,-1},
        {true,"Copy message","square.on.square",copy,copy_value},
        {can_reply,"Reply","arrowshape.turn.up.left",reply,1},
        {details,"View turn details","waveform.path.ecg.rectangle",turn,5},
    }
    y := m.y+top
    for item in choices {
        if !item.enabled { continue }
        row := box(m.x+5,y,m.w-10,27)
        symbol(c,{row.x+6,row.y,16,row.h},item.icon,.Muted,13)
        label(c,{row.x+31,row.y,row.w-35,row.h},item.label,.Detail)
        target(c,row,item.label,item.action,item.value,.Row,radius=BUTTON_RADIUS)
        y += 27
    }
    return more
}
