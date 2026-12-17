package feature_42_fields
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
I :: catalog.Input
names := [?]cstring{"Name","Description","Validation","Code","Project details","Search"}
icons := [?]cstring{"person","text.alignleft","exclamationmark.circle","number","list.bullet.rectangle","magnifyingglass"}

story :: proc() -> catalog.Example {
    return {"Text fields","character.cursor.ibeam","Edit a labeled form, check a Device code or filter a list.",.Controls,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    p := catalog.inspector(c,r,s,names[:],"Field type","Enabled")
    catalog.hint(c,p,"⌘A","Select all")
    catalog.hint(c,p,"⌘Z","Undo",1)
    w := min(f32(386),r.preview.w-48)
    switch s.variant {
    case 3: device_code(c,ui.center(r.preview,min(w,ui.CODE_FIELD_WIDTH),172),s)
    case 4: project_details(c,ui.center(r.preview,w,288),s)
    case 5: search(c,ui.center(r.preview,w,254),s)
    case: simple_field(c,ui.center(r.preview,w,s.variant==1 ? 206 : 150),s)
    }
}

simple_field :: proc(c:^ui.Canvas,b:ui.Box,s:catalog.State) {
    labels := [?]cstring{"Project name","Description","Captain name"}
    title := labels[s.variant]
    disabled := s.toggle==0
    invalid := s.variant==2 && s.typed>0 && s.typed<3
    ui.label(c,{b.x,b.y,b.w,22},title,.Label,disabled ? .Muted : .Text)
    multiline := s.variant==1
    ui.form_field(c,{b.x,b.y+29,b.w,b.h-112},title,A.Edit,i32(multiline ? I.Notes : I.Field),
        multiline ? .Editor : .Field,invalid,disabled)
    hint:cstring = s.variant==2 ? "Use at least three characters." : "Only visible in this example."
    receipt(c,{b.x,b.y+b.h-76,b.w,24},s,hint,invalid)
    catalog.submit(c,{b.x+b.w-108,b.y+b.h-30,108,ui.BUTTON_MD},"Save",!disabled && s.typed>0 && !invalid)
}

device_code :: proc(c:^ui.Canvas,b:ui.Box,s:catalog.State) {
    disabled := s.toggle==0
    ui.label(c,{b.x,b.y,b.w,24},"Device login code",.Label,disabled ? .Muted : .Text)
    ui.code_field(c,{b.x,b.y+33,b.w,ui.SPACE*10},"Device login code",A.Edit,i32(I.One_Time_Code),disabled)
    if s.sent != 0 {
        ui.label(c,{b.x,b.y+86,b.w,24},"Code checked",.Detail,.Success)
    } else {
        ui.label(c,{b.x,b.y+86,b.w,24},"Enter all eight letters or numbers.",.Detail,.Muted)
    }
    catalog.submit(c,{b.x+b.w-126,b.y+128,126,ui.BUTTON_MD},"Check code",!disabled && s.typed==ui.CODE_FIELD_LENGTH)
}

project_details :: proc(c:^ui.Canvas,b:ui.Box,s:catalog.State) {
    disabled := s.toggle==0
    invalid := s.typed>0 && s.typed<3
    ui.card(c,b)
    p := ui.inset(b,18)
    ui.label(c,{p.x,p.y,p.w,24},"Project details",.Subtitle)
    ui.label(c,{p.x,p.y+42,p.w,20},"Project name",.Label,disabled ? .Muted : .Text)
    ui.form_field(c,{p.x,p.y+65,p.w,39},"Project name",A.Edit,i32(I.Field),invalid=invalid,disabled=disabled)
    if invalid {
        ui.label(c,{p.x,p.y+108,p.w,21},"Use at least three characters.",.Detail,.Danger_Text)
    }
    ui.label(c,{p.x,p.y+137,p.w,20},"Project description",.Label,disabled ? .Muted : .Text)
    ui.form_field(c,{p.x,p.y+160,p.w,44},"Project description",A.Edit,i32(I.Notes),.Editor,disabled=disabled)
    if s.sent != 0 { ui.label(c,{p.x,p.y+221,p.w-120,ui.BUTTON_MD},"Project saved",.Detail,.Success) }
    catalog.submit(c,{p.x+p.w-108,p.y+221,108,ui.BUTTON_MD},"Save Project",!disabled && s.typed>=3)
}

search :: proc(c:^ui.Canvas,b:ui.Box,s:catalog.State) {
    disabled := s.toggle==0
    names := [?]cstring{"Planning","Research","Release"}
    ui.label(c,{b.x,b.y,b.w,24},"Search files",.Label,disabled ? .Muted : .Text)
    area := ui.box(b.x,b.y+32,b.w,b.h-32)
    let_clear := s.typed>0
    ui.form_field(c,{area.x,area.y,area.w,40},"Search files",A.Edit,i32(I.Search),.Search,disabled=disabled,trailing=let_clear ? 34 : 0)
    if let_clear {
        ui.icon_button(c,{area.x+area.w-39,area.y+4,34,32},"Clear search","xmark.circle.fill",A.Clear,0,.Muted,enabled=!disabled)
    }
    y := area.y+52
    found := false
    for name,i in names {
        ui.candidate(c,name,i32(i))
        if !catalog.matched(s,i) { continue }
        ui.list_row(c,{area.x,y,area.w,38},name,"doc",A.Select,i32(i)+1,s.selection==i32(i)+1)
        found = true
        y += 42
    }
    if !found { ui.label(c,{area.x,y,area.w,28},"No matching files",.Detail,.Muted) }
}

receipt :: proc(c:^ui.Canvas,b:ui.Box,s:catalog.State,hint:cstring,invalid:bool) {
    if s.sent != 0 {
        ui.symbol(c,{b.x,b.y,20,b.h},"checkmark.circle.fill",.Success,15)
        ui.value(c,{b.x+26,b.y,b.w-26,b.h},"submitted",0,.Detail)
    } else {
        ui.label(c,b,hint,.Detail,invalid ? .Danger_Text : .Muted)
    }
}
