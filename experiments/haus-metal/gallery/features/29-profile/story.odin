package feature_29_profile
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Profile","Skills","Projects"}
icons := [?]cstring{"person","book","number"}
abilities := [?]cstring{"Design review","Search issues","Draft release notes"}

story :: proc() -> catalog.Example {
    return {"Captain profile","person.crop.rectangle","Edit a Captain’s profile, permissions and assigned skills.",.Workspace,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    p := catalog.inspector(c,r,s,names[:],"Section")
    catalog.hint(c,p,"Tab","Next control")
    b := ui.center(r.preview,min(f32(408),r.preview.w-46),364)
    ui.card(c,b)
    d := ui.inset(b,20)
    ui.photo(c,{d.x,d.y,46,46},"blippy",ui.identity_radius(46))
    if s.sent!=0 { ui.value(c,{d.x+60,d.y,d.w-63,24},"submitted",0,.Subtitle) }
    else { ui.label(c,{d.x+60,d.y,d.w-63,24},"Blippy",.Subtitle) }
    ui.label(c,{d.x+60,d.y+25,d.w-63,22},"Captain · Product design",.Detail,.Muted)
    ui.separator(c,d,65)
    if s.variant==0 {
        ui.label(c,{d.x,d.y+84,d.w,22},"Display name",.Label)
        catalog.edit(c,{d.x,d.y+112,d.w,39},"New display name",.Field)
        ui.label(c,{d.x,d.y+168,102,34},"Device",.Detail)
        catalog.select_menu(c,{d.x+d.w-192,d.y+168,192,34},"Device",catalog.devices[:],s.device,.Device,"laptopcomputer")
        ui.label(c,{d.x,d.y+217,102,34},"Model",.Detail)
        catalog.select_menu(c,{d.x+d.w-192,d.y+217,192,34},"Model",catalog.models[:],s.model,.Model,"cpu")
        catalog.submit(c,{d.x+d.w-98,d.y+d.h-30,98,ui.BUTTON_MD},"Rename",s.typed>0)
    } else {
        skills := s.variant==1
        labels := skills ? abilities[:] : catalog.projects[:]
        for name,i in labels {
            row := ui.box(d.x,d.y+87+f32(i)*68,d.w,50)
            bit := i32(1)<<uint(i)
            on := catalog.flag(s,bit) != (i==1)
            if skills {
                ui.item(c,{row.x,row.y,row.w-96,50},name,on ? "Enabled" : "Available","book",on ? .Accent : .Neutral)
                ui.button(c,A.Flag,{row.x+row.w-92,row.y+9,92,ui.BUTTON_MD},on ? "Remove" : "Add",.Secondary,value=bit)
            } else { ui.choice(c,row,name,A.Flag,bit,on) }
        }
    }
}
