package feature_24_work
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Board","List","Issue"}
icons := [?]cstring{"rectangle.3.group","list.bullet","checklist"}
states := [?]cstring{"Open","In progress","Done"}

story :: proc() -> catalog.Example {
    return {"Work board","rectangle.3.group","Move an issue between columns or switch to a list.",.Workspace,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    p := catalog.inspector(c,r,s,names[:],"View")
    catalog.select_menu(c,{p.x,p.y,p.w,36},"Issue status",states[:],s.selection,.Select,"circle.dotted")
    b := ui.center(r.preview,r.preview.w-34,282)
    ui.label(c,{b.x+4,b.y,b.w,28},"Work",.Subtitle)
    if s.variant == 0 {
        for state,i in states {
            col := ui.columns({b.x,b.y+48,b.w,221},i,3,8)
            ui.fill(c,col,.Base,14)
            ui.label(c,{col.x+13,col.y+10,col.w-22,24},state,.Label)
            if i32(i)==s.selection {
                row := ui.box(col.x+7,col.y+48,col.w-14,116)
                ui.card(c,row,12)
                ui.label(c,{row.x+12,row.y+12,row.w-24,22},"HAU-128",.Caption,.Muted)
                ui.label(c,{row.x+12,row.y+42,row.w-20,24},"Fix the sidebar",.Label)
                ui.photo(c,{row.x+12,row.y+78,24,24},"tiny",7)
                ui.symbol(c,{row.x+row.w-36,row.y+78,24,24},"ellipsis",.Muted,14)
                ui.target(c,row,"Move issue",A.Menu,6,.Popup)
                for name,j in states { ui.menu_item(c,name,A.Select,i32(j),i==j) }
            } else {
                ui.button(c,A.Select,ui.center(col,col.w-16,32),"Move here",.Ghost,value=i32(i))
            }
        }
    } else {
        row := ui.box(b.x+10,b.y+60,b.w-20,66)
        ui.item(c,row,"Fix the sidebar","HAU-128 · Tiny","checklist",.Accent,136)
        catalog.select_menu(c,{row.x+row.w-134,row.y+16,134,34},"Change status",states[:],s.selection,.Select)
        ui.separator(c,b,143)
        if s.variant==2 {
            ui.label(c,{row.x,b.y+166,row.w,24},"Keep unread badges aligned across Projects.")
            ui.button(c,A.Trigger,{row.x,b.y+218,126,ui.BUTTON_MD},s.trigger==1 ? "Following" : "Follow",.Secondary)
        } else {
            ui.disclosure(c,{row.x,b.y+155,row.w,38},"Related Tasks",A.Trigger,0,s.trigger==1)
            ui.disclosure_body(c,{row.x,b.y+193,row.w,68},A.Trigger,0)
            if s.trigger==1 { ui.item(c,{row.x+16,b.y+203,row.w-16,54},"Verify keyboard order","Complete","checkmark",.Success) }
        }
    }
}
