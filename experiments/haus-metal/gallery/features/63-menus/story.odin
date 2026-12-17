package feature_63_menus
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Project","Captain","File"}
icons := [?]cstring{"number","person","doc"}
titles := [?]cstring{"product","Blippy","Release notes.md"}

story :: proc() -> catalog.Example {
    return {"Context menus","menubar.rectangle","Right-click the row or use the same actions from the trailing menu.",.Feedback,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    p := catalog.inspector(c,r,s,names[:],"Context")
    catalog.hint(c,p,"⌃↩","Open menu")
    catalog.hint(c,p,"⇧F10","Open menu",1)
    b := ui.center(r.preview,min(r.preview.w-44,f32(408)),72)
    ui.card(c,b)
    title := titles[s.variant]
    ui.item(c,{b.x+16,b.y,b.w-136,b.h},title,s.trigger==0 ? "Active" : "Archived",icons[s.variant],.Accent)
    if catalog.flag(s,1) { ui.symbol(c,{b.x+b.w-94,b.y,34,b.h},"pin.fill",.Muted,15) }
    ui.target(c,{b.x,b.y,b.w-55,b.h},title,A.Menu,1,.Popup)
    choices(c,s)
    ui.icon_button(c,{b.x+b.w-48,b.y+18,36,36},"More actions","ellipsis",A.Menu,2,.Muted,role=.Popup)
    choices(c,s)
    if s.copied==1 { ui.label(c,ui.center(b,b.w,28,78),"Copied",.Caption,.Muted,.Center) }
}

choices :: proc(c:^ui.Canvas,s:catalog.State) {
    ui.menu_item(c,catalog.flag(s,1) ? "Unpin" : "Pin",A.Flag,1)
    ui.menu_item(c,"Copy name",A.Copy,i32(catalog.Copy.Name))
    ui.menu_item(c,s.trigger==0 ? "Archive" : "Restore",A.Trigger)
}
