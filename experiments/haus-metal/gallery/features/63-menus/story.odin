package feature_63_menus
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Project","Captain","File","Issue"}
icons := [?]cstring{"number","person","doc","checklist"}
titles := [?]cstring{"product","Blippy","Release notes.md"}
issue_statuses := [?]cstring{"Backlog","Todo","In progress","Done","Canceled"}

story :: proc() -> catalog.Example {
    return {"Context menus","menubar.rectangle","Open row context menus and trailing action menus.",.Feedback,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    p := catalog.inspector(c,r,s,names[:],"Context")
    catalog.hint(c,p,"⌃↩","Open menu")
    catalog.hint(c,p,"⇧F10","Open menu",1)
    b := ui.center(r.preview,min(r.preview.w-44,f32(408)),72)
    if s.variant == 3 {
        issue(c,r.preview,b,s)
        return
    }
    ui.card(c,b)
    title := titles[s.variant]
    ui.item(c,{b.x+16,b.y,b.w-136,b.h},title,s.trigger==0 ? "Active" : "Archived",icons[s.variant],.Accent)
    if catalog.flag(s,1) { ui.symbol(c,{b.x+b.w-94,b.y,34,b.h},"pin.fill",.Muted,15) }
    ui.target(c,{b.x,b.y,b.w-55,b.h},title,A.None,1,.Row)
    choices(c,s)
    ui.icon_button(c,{b.x+b.w-48,b.y+18,36,36},"More actions","ellipsis",A.Menu,2,.Muted,role=.Popup)
    choices(c,s)
    if s.copied==1 { ui.label(c,ui.center(b,b.w,28,78),"Copied",.Caption,.Muted,.Center) }
}

issue :: proc(c:^ui.Canvas, preview,b:ui.Box, s:catalog.State) {
    ui.card(c,b)
    ui.item(c,{b.x+16,b.y,b.w-70,b.h},"HAU-128",issue_statuses[s.selection],"checklist",.Accent)
    ui.target(c,{b.x,b.y,b.w-55,b.h},"HAU-128",A.None,1,.Row)
    ui.icon_button(c,{b.x+b.w-48,b.y+18,36,36},"HAU-128 actions","ellipsis",A.Menu,2,.Muted,role=.Popup)
    ui.menu_header(c,"Status")
    for name,i in issue_statuses { ui.menu_item(c,name,A.Select,i32(i),checked=s.selection==i32(i)) }
    ui.menu_separator(c)
    ui.menu_item(c,"Copy code",A.Copy,i32(catalog.Copy.Issue_Code))
    ui.menu_item(c,"Copy link",A.Copy,i32(catalog.Copy.Issue_Link))
    if s.notice != 0 {
        notice := ui.box(preview.x+preview.w-220,preview.y+18,204,44)
        ok := s.notice != 3
        ui.card(c,notice,ink=.Overlay)
        ui.symbol(c,{notice.x+4,notice.y,32,notice.h},ok ? "checkmark.circle.fill" : "exclamationmark.circle.fill",ok ? .Success : .Danger,16)
        message: cstring = s.notice == 1 ? "HAU-128 copied" : s.notice == 2 ? "Link copied" : "Could not copy"
        ui.label(c,{notice.x+38,notice.y,notice.w-46,notice.h},message,.Label)
    }
}

choices :: proc(c:^ui.Canvas,s:catalog.State) {
    ui.menu_item(c,catalog.flag(s,1) ? "Unpin" : "Pin",A.Flag,1)
    ui.menu_item(c,"Copy name",A.Copy,i32(catalog.Copy.Name))
    ui.menu_item(c,s.trigger==0 ? "Archive" : "Restore",A.Trigger)
}
