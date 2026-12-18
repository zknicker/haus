package feature_34_members
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Members","Invite","Roles"}
icons := [?]cstring{"person.2","envelope","person.badge.key"}
roles := [?]cstring{"Member","Admin"}

story :: proc() -> catalog.Example {
    return {"Members","person.2","Invite a teammate, update their role or remove their access locally.",.Workspace,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    p := catalog.inspector(c,r,s,names[:],"People")
    catalog.hint(c,p,"⌃↩","Member actions")
    b := ui.center(r.preview,min(f32(426),r.preview.w-40),290)
    d := ui.inset(b,12)
    ui.label(c,{d.x,d.y,d.w-108,30},"Server members",.Subtitle)
    ui.button(c,A.Panel,{d.x+d.w-93,d.y,93,ui.BUTTON_MD},"Invite",.Secondary,value=1)
    row(c,{d.x,d.y+57,d.w,58},"Zach","Owner","owner")
    ui.separator(c,d,126)
    if s.trigger==0 {
        area := ui.box(d.x,d.y+139,d.w,60)
        row(c,area,"Alex",roles[s.selection],nil)
        if s.variant==2 {
            catalog.select_menu(c,{d.x+d.w-124,area.y+12,124,34},"Role",roles[:],s.selection,.Select)
        } else {
            ui.target(c,{area.x,area.y,area.w-52,area.h},"Alex",A.Menu,1,.Popup)
            menu(c,s)
            ui.icon_button(c,{d.x+d.w-36,area.y+12,36,36},"Member menu","ellipsis",A.Menu,2,role=.Popup)
            menu(c,s)
        }
    } else { ui.button(c,A.Trigger,{d.x,d.y+146,164,ui.BUTTON_MD},"Undo removal",.Outline) }
    if s.sent!=0 {
        ui.value(c,{d.x,d.y+214,d.w-115,30},"submitted",0)
        ui.chip(c,{d.x+d.w-95,d.y+216,95,26},"Invited",.Success)
    } else if s.variant==1 {
        ui.button(c,A.Panel,{d.x,d.y+222,169,ui.BUTTON_MD},"Invite by email",.Outline,value=1,key=2)
    }
    if s.panel==1 {
        panel := catalog.dialog(c,r,"Invite a teammate",404,214)
        ui.label(c,{panel.x,panel.y,panel.w,28},"Invite a teammate",.Subtitle)
        catalog.edit(c,{panel.x,panel.y+44,panel.w,38},"Email address",.Field)
        ui.label(c,{panel.x,panel.y+90,panel.w,20},"This example sends no email.",.Detail,.Muted)
        ui.button(c,A.Panel,{panel.x+panel.w-195,panel.y+138,92,ui.BUTTON_MD},"Cancel",.Secondary)
        catalog.submit(c,{panel.x+panel.w-96,panel.y+138,96,ui.BUTTON_MD},"Invite",s.typed>0)
    }
}

row :: proc(c:^ui.Canvas,b:ui.Box,name,role,photo:cstring) {
    avatar := ui.box(b.x,b.y+11,36,36)
    if photo!=nil { ui.photo(c,avatar,photo,ui.identity_radius(avatar.w)) }
    else { ui.identity(c,avatar,"person",.Accent) }
    ui.item(c,{b.x+49,b.y,b.w-188,b.h},name,role)
}

menu :: proc(c:^ui.Canvas,s:catalog.State) {
    for label,i in roles { ui.menu_item(c,label,A.Select,i32(i),s.selection==i32(i)) }
    ui.menu_item(c,"Remove member",A.Trigger)
}
