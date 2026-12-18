package catalog
import "kit:ui"

// Inspector choices and variant tiles have different focus identities, but one value.
inspector :: proc(c:^ui.Canvas,r:Regions,s:State,names:[]cstring,title:cstring = "State",toggle:cstring = nil) -> ui.Box {
    p := ui.inset(r.inspector,20)
    ui.label(c,{p.x,p.y,p.w,22},title,.Label)
    y := p.y+33
    for name,i in names {
        ui.choice(c,{p.x,y,p.w,34},name,Action.Choose,i32(i),s.variant == i32(i),true)
        y += 36
    }
    ui.separator(c,p,y-p.y+14)
    y += 30
    if toggle != nil {
        ui.switcher(c,Action.Toggle,{p.x,y,p.w,36},toggle,s.toggle != 0)
        y += 48
    }
    return {p.x,y,p.w,p.y+p.h-y}
}

variants :: proc(c:^ui.Canvas,r:Regions,s:State,names,icons:[]cstring) {
    for _,i in names {
        tile := variant(c,r,s,names,i)
        ui.symbol(c,tile,icons[i],i32(i)==s.variant ? .Text : .Muted,24)
    }
}

hint :: proc(c:^ui.Canvas,b:ui.Box,key,action:cstring,index:int = 0) {
    y := b.y+6+f32(index)*32
    ui.key(c,{b.x,y,58,22},key)
    ui.label(c,{b.x+68,y,b.w-68,22},action,.Detail,.Muted)
}

select_menu :: proc(c:^ui.Canvas, b:ui.Box, name:cstring, items:[]cstring, active:i32,
                    action:Action, icon:cstring = nil) {
    ui.picker(c,b,name,items[active],Action.Menu,i32(action),icon)
    if action == .Model { model_options(c,active); return }
    for item,i in items { ui.menu_item(c,item,action,i32(i),i32(i)==active) }
}

inline_menu :: proc(c:^ui.Canvas,row:^ui.Box,title:cstring,choices:[]cstring,selected:i32,action:Action,icon:cstring) {
    b := row^
    b.w = ui.inline_width(c.measure(choices[selected],13*c.text_scale))
    owner := action == .Project || action == .Device ? Action.Native_Picker : .Menu
    ui.inline_picker(c,b,title,icon,owner,i32(action),choices[selected],model=action==.Model)
    row.x += b.w+ui.INLINE_GAP
    if action == .Model { model_options(c,selected); return }
    for name,i in choices { ui.menu_item(c,name,action,i32(i),i32(i)==selected) }
}

edit :: proc(c:^ui.Canvas,b:ui.Box,name:cstring,input:Input,role:ui.Role = .Field,
             invalid:bool = false,disabled:bool = false,trailing:f32 = 0) {
    ui.field(c,b,name,Action.Edit,i32(input),role,invalid,disabled,trailing)
}

submit :: proc(c:^ui.Canvas,b:ui.Box,title:cstring,enabled:bool) {
    ui.button(c,Action.Submit,b,title,disabled=!enabled)
}

matched :: proc(s:State,index:int) -> bool {
    return s.matches & (1 << uint(index)) != 0
}

dialog :: proc(c:^ui.Canvas,r:Regions,title:cstring,w,h:f32) -> ui.Box {
    area := ui.box(0,0,r.bar.x+r.bar.w,r.variants.y+r.variants.h+24)
    ui.modal(c,area,title)
    panel := ui.center(area,w,h)
    ui.card(c,panel)
    return ui.inset(panel,22)
}
