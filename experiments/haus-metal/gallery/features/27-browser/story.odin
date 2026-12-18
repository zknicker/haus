package feature_27_browser
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Page","Loading","Error"}
icons := [?]cstring{"globe","arrow.clockwise","exclamationmark.triangle"}

story :: proc() -> catalog.Example {
    return {"Browser toolbar","globe","Exercise an address field, local history and a page menu offline.",.Navigation,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    p := catalog.inspector(c,r,s,names[:],"Page")
    catalog.hint(c,p,"↩","Open locally")
    catalog.hint(c,p,"↑ ↓","History",1)
    catalog.hint(c,p,"⇧⌫","Remove visit",2)
    b := ui.center(r.preview,r.preview.w-38,312)
    ui.card(c,b,ui.SHELL_RADIUS,curve=.Round)
    y := b.y+12
    ui.icon_button(c,{b.x+10,y,32,35},"Back","chevron.left",A.Select,0,enabled=s.selection==1)
    ui.icon_button(c,{b.x+44,y,32,35},"Forward","chevron.right",A.Select,1,enabled=s.selection==0 && s.sent!=0)
    ui.icon_button(c,{b.x+78,y,32,35},s.variant==1 && s.trigger==0 ? "Stop loading" : "Reload","arrow.clockwise",A.Trigger)
    catalog.edit(c,{b.x+114,y,b.w-170,36},"Page address",.Field,.Field,trailing=32)
    ui.icon_button(c,{b.x+b.w-90,y+2,32,32},"Go","arrow.right",A.Submit,1,enabled=s.typed>0)
    ui.icon_button(c,{b.x+b.w-48,y,38,35},"Page menu","ellipsis",A.Menu,7,role=.Popup)
    ui.menu_item(c,catalog.flag(s,2) ? "Remove bookmark" : "Bookmark",A.Flag,2)
    ui.menu_item(c,"Copy address",A.Copy,i32(s.sent!=0 && s.selection==1 ? catalog.Copy.Sent : catalog.Copy.Link))
    ui.separator(c,b,58)
    if s.variant==1 && s.trigger==0 && s.sent==0 {
        ui.effect(c,ui.center(b,32,32),.Spinner)
    } else if s.variant==2 && s.trigger==0 && s.sent==0 {
        ui.empty(c,b,"wifi.slash","Page unavailable","Check your connection.")
        ui.button(c,A.Trigger,ui.center(b,102,ui.BUTTON_MD,94),"Try again",.Outline,value=1)
    } else {
        ui.symbol(c,ui.center(b,40,40,-14),catalog.flag(s,2) ? "bookmark.fill" : "globe",.Muted,27)
        address := ui.center(b,260,28,40)
        if s.sent!=0 && s.selection==1 { ui.value(c,address,"submitted",0) }
        else { ui.label(c,address,"https://haus.chat",.Label,.Text,.Center) }
        ui.label(c,ui.center(b,340,26,83),"Local preview · no network request",.Detail,.Muted,.Center)
    }
}
