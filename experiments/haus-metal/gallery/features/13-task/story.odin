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
    // Short previews need the full height for work details, a sent message and a file draft.
    compact := b.h < 500
    header := b
    if compact {
        header = {p.x,p.y+82,p.w,32}
        ui.label(c,header,"Add Inbox shortcuts",.Label)
        header.y += 34
        header.w = 140
    } else {
        ui.label(c,{b.x,b.y,b.w-152,32},"Tasks  ›  Add Inbox shortcuts",.Label)
        ui.separator(c,b,44)
    }
    ui.button(c,A.Trigger,{header.x+header.w-140,header.y,104,ui.BUTTON_MD},s.trigger == 0 ? "Follow" : "Following",.Secondary)
    ui.icon_button(c,{header.x+header.w-32,header.y,32,32},"Task menu","ellipsis",A.Menu,2,.Muted,role=.Popup)
    ui.menu_item(c,catalog.flag(s,4) ? "Restore Task" : "Archive Task",A.Flag,4)
    if catalog.flag(s,4) {
        ui.empty(c,b,"archivebox","Archived","Restore from the Task menu.")
        return
    }
    summary := [?]cstring{"Add keyboard shortcuts for Inbox.","Which shortcut should I use?",
        "Test failed. Expand the activity to inspect the result.","Added shortcuts to answer Decisions in Inbox."}
    working := s.variant == 0 && !catalog.flag(s,8)
    h := catalog.composer_height(s)
    // Keep the disclosure reachable above the growing composer, including all three details.
    receipt:f32 = compact ? 26 : 37
    if compact {
        b.y = r.preview.y+ui.SPACE
        b.h = r.preview.h-2*ui.SPACE
    }
    room := b.h-h-(s.sent!=0 ? receipt : 0)
    top := min(f32(100),room-4*ui.ACTIVITY_HEIGHT-3*ui.ACTIVITY_DETAIL_HEIGHT-4)
    if top >= 86 {
        ui.readable(c,{b.x,b.y+top-38,b.w,26},summary[s.variant],A.Copy,0,s.variant==2 ? .Danger_Text : .Text)
        ui.menu_item(c,"Copy message",A.Copy,0)
    }
    activity(c,{b.x,b.y+top,b.w,room-top},s)
    if s.sent != 0 {
        ui.label(c,{b.x,b.y+room,92,23},working ? behavior[s.selection] : "Sent",.Caption,.Muted)
        ui.value(c,{b.x+92,b.y+room,b.w-92,23},"submitted",0)
    }
    catalog.composer(c,{b.x,b.y+b.h-h,b.w,h},s,stop=working)
    catalog.history(c,r,s)
}

activity :: proc(c:^ui.Canvas, b:ui.Box, s:catalog.State) {
    details := [?]cstring{"Running bun test…","Waiting for your decision","Failed after 8s",
        "Worked for 1m 10s · read 1 file, edited 1 file, ran 1 command"}
    name := catalog.flag(s,8) ? cstring("Stopped") : details[s.variant]
    if c.measure(name,14*c.text_scale)+32 > b.w { name = "Worked for 1m 10s · 3 steps" }
    open := catalog.flag(s,1)
    log := ui.box(b.x,b.y,min(b.w,576),ui.ACTIVITY_HEIGHT)
    bits := [?]i32{16,32,2}
    h:f32 = 2 + ui.ACTIVITY_HEIGHT*3
    for bit in bits { if catalog.flag(s,bit) { h += ui.ACTIVITY_DETAIL_HEIGHT } }
    ui.activity(c,log,name,A.Flag,1,open,h)
    if !open { return }
    titles := [?]cstring{"Read shortcut-groups.ts","Edited shortcut-groups.ts","Ran bun test apps/website/src/features/shortcuts"}
    marks := [?]cstring{"doc.text","doc.badge.ellipsis","terminal"}
    output := [?]cstring{"Read 128 lines","Added a shortcut for Inbox",s.variant==2 ? "1 failed · expected 0, received 1" : "8 passed"}
    row := ui.box(b.x,log.y+log.h,log.w,ui.ACTIVITY_HEIGHT)
    for bit,i in bits {
        expanded := catalog.flag(s,bit)
        below := row.y + row.h + (expanded ? ui.ACTIVITY_DETAIL_HEIGHT : 0)
        remaining := log.y + log.h + h - below
        ui.activity_step(c,row,titles[i],marks[i],i==2 ? nil : "apps/website/src/features/shortcuts",
            i==2 ? "35s" : "1.0s", A.Flag,bit,expanded,output[i],remaining,has_next=i+1<len(bits))
        row.y = below
    }
}
