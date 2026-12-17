package feature_13_task
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Working","Waiting","Failed","Complete"}
icons := [?]cstring{"bolt","pause","exclamationmark.triangle","checkmark"}

story :: proc() -> catalog.Example {
    return {"Task chat","checklist","Follow a Task, inspect its work and send a steering message.",.Chat,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    p := catalog.inspector(c,r,s,names[:],"Activity")
    ui.label(c,{p.x,p.y,p.w,24},"While working",.Label)
    behavior := [?]cstring{"Steer","Interrupt","Queue"}
    catalog.select_menu(c,{p.x,p.y+33,p.w,34},"Delivery",behavior[:],s.selection,.Select)
    b := ui.inset(r.preview,20)
    ui.label(c,{b.x,b.y,b.w-152,32},"Tasks  ›  Fix the unread badge",.Label)
    ui.button(c,A.Trigger,{b.x+b.w-140,b.y,104,ui.BUTTON_MD},s.trigger == 0 ? "Follow" : "Following",.Secondary)
    ui.icon_button(c,{b.x+b.w-32,b.y,32,32},"Task menu","ellipsis",A.Menu,2,.Muted,role=.Popup)
    ui.menu_item(c,catalog.flag(s,4) ? "Restore Task" : "Archive Task",A.Flag,4)
    ui.separator(c,b,44)
    if catalog.flag(s,4) {
        ui.empty(c,b,"archivebox","Archived","Restore from the Task menu.")
        return
    }
    ui.readable(c,{b.x,b.y+62,b.w,26},"Keep the unread count correct on reconnect.",A.Copy,0)
    ui.menu_item(c,"Copy message",A.Copy,0)
    working := s.variant == 0 && !catalog.flag(s,8)
    details := [?]cstring{"Running bun test…","Waiting for your decision","Failed after 8s","Worked for 38s · read 3 files"}
    log := ui.box(b.x,b.y+100,b.w,34)
    ui.disclosure(c,log,catalog.flag(s,8) ? "Stopped" : details[s.variant],A.Flag,1,catalog.flag(s,1))
    if catalog.flag(s,1) {
        ui.item(c,{b.x+24,b.y+140,b.w-24,54},"Read sidebar.ts","Checked the read marker","doc.text")
        ui.disclosure(c,{b.x+26,b.y+198,b.w-26,30},"bun test · sidebar",A.Flag,2,catalog.flag(s,2))
        if catalog.flag(s,2) {
            ui.label(c,{b.x+48,b.y+232,b.w-48,24},s.variant == 2 ? "1 failed · expected 0, received 1" : "5 passed",.Mono,.Muted)
        }
    } else if s.variant == 2 {
        ui.banner(c,{b.x,b.y+148,b.w,64},"Test failed","Expand the activity row to inspect the result.","exclamationmark.triangle",.Danger)
    } else if s.variant == 3 {
        ui.readable(c,{b.x,b.y+155,b.w,30},"The read marker now follows the last visible message.",A.Copy,0)
        ui.menu_item(c,"Copy message",A.Copy,0)
    }
    h := catalog.composer_height(s)
    if s.sent != 0 {
        ui.label(c,{b.x,b.y+b.h-h-37,92,23},working ? behavior[s.selection] : "Sent",.Caption,.Muted)
        ui.value(c,{b.x+92,b.y+b.h-h-37,b.w-92,23},"submitted",0)
    }
    catalog.composer(c,{b.x,b.y+b.h-h,b.w,h},s,stop=working)
    catalog.history(c,r,s)
}
