package feature_33_access
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Account","Device","Vault","Update"}
icons := [?]cstring{"person.crop.circle","laptopcomputer","lock.shield","arrow.down.circle"}
titles := [?]cstring{"GitHub","Studio Mac","Team vault","Studio Mac"}
grants := [?][2]cstring{{"#product","#planning"},{"Shared","Computer use"},{"Blippy","Tiny"}}

story :: proc() -> catalog.Example {
    return {"Connections","point.3.connected.trianglepath.dotted","Change local access and compare online, disconnected and unavailable states.",.Workspace,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    p := catalog.inspector(c,r,s,names[:],"Resource","Online")
    ui.label(c,{p.x,p.y,p.w,28},"Sample access only",.Caption,.Muted)
    b := ui.center(r.preview,min(f32(436),r.preview.w-46),312)
    ui.card(c,b)
    d := ui.inset(b,20)
    online := s.toggle!=0
    linked := s.trigger==0
    update := s.variant==3
    detail:cstring = !online ? "Unavailable" : update ? (linked ? "Update ready" : "Up to date") : linked ? "Connected" : "Disconnected"
    ui.item(c,{d.x,d.y,d.w,54},titles[s.variant],detail,icons[s.variant],!online ? .Warning : linked ? .Success : .Neutral)
    ui.separator(c,d,70)
    if !online {
        ui.empty(c,{d.x,d.y+90,d.w,154},"wifi.slash","Offline","Reconnect to change access.")
        return
    }
    if update {
        ui.label(c,{d.x,d.y+92,d.w,25},linked ? "Update this Computer before restarting." : "The Computer is ready.",.Detail)
        ui.button(c,A.Trigger,{d.x,d.y+151,164,ui.BUTTON_MD},linked ? "Update Computer" : "Reset example",.Secondary)
        return
    }
    if linked {
        for i in 0..<2 {
            value := i32(1)<<uint(i)
            ui.switcher(c,A.Flag,{d.x,d.y+88+f32(i)*51,d.w,41},grants[s.variant][i],catalog.flag(s,value),value=value)
        }
    } else { ui.label(c,{d.x,d.y+125,d.w,27},"Connect to manage permissions.",.Detail,.Muted) }
    ui.button(c,A.Trigger,{d.x,d.y+d.h-34,125,ui.BUTTON_MD},linked ? "Disconnect" : "Connect",linked ? .Danger_Soft : .Secondary)
}
