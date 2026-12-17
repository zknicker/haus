package feature_37_files
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Selection","Revisions","Sharing"}
icons := [?]cstring{"checkmark.circle","clock.arrow.circlepath","link"}
files := [?]cstring{"Brief.md","Cove.png","Release notes.pdf"}
versions := [?]cstring{"Earlier","Current"}

story :: proc() -> catalog.Example {
    return {"File actions","doc.on.doc","Move a selection, restore a revision or revoke a sample link.",.Workspace,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    p := catalog.inspector(c,r,s,names[:],"Manage files")
    catalog.hint(c,p,"Space","Select")
    b := ui.center(r.preview,min(f32(436),r.preview.w-40),290)
    ui.card(c,b)
    d := ui.inset(b,20)
    ui.item(c,{d.x,d.y,d.w,49},s.variant==0 ? "Product" : "Brief.md",s.variant==0 ? "3 files" : "Markdown",s.variant==0 ? "folder" : "doc.text",.Accent)
    ui.separator(c,d,62)
    if s.variant==0 {
        if s.notice==1 {
            ui.label(c,{d.x,d.y+103,d.w,25},"Moved to Planning",.Label)
            ui.button(c,A.Notice,{d.x,d.y+166,99,ui.BUTTON_MD},"Undo",.Secondary)
            return
        }
        for name,i in files {
            bit := i32(1)<<uint(i)
            ui.choice(c,{d.x,d.y+72+f32(i)*38,d.w,35},name,A.Flag,bit,catalog.flag(s,bit))
        }
        ui.button(c,A.Notice,{d.x+d.w-164,d.y+214,164,ui.BUTTON_MD},"Move to Planning",disabled=s.flags==0,value=1)
    } else if s.variant==1 {
        ui.segments(c,A.Select,{d.x,d.y+83,d.w,34},versions[:],s.selection)
        ui.readable(c,{d.x,d.y+142,d.w,48},s.selection==0 || s.trigger!=0 ? "Invite the first ten testers." : "Invite the first five testers.",A.Copy,0)
        ui.menu_item(c,"Copy text",A.Copy)
        ui.button(c,A.Trigger,{d.x+d.w-126,d.y+214,126,ui.BUTTON_MD},s.trigger!=0 ? "Restored" : "Restore",.Secondary,disabled=s.selection==1 || s.trigger!=0)
    } else {
        ui.switcher(c,A.Toggle,{d.x,d.y+82,d.w,38},"Anyone with the link",s.toggle!=0)
        if s.toggle==0 { ui.label(c,{d.x,d.y+154,d.w,26},"Access restricted",.Detail,.Muted); return }
        ui.readable(c,{d.x,d.y+147,d.w,34},"https://example.invalid/brief",A.Copy,0)
        ui.menu_item(c,"Copy link",A.Copy,0)
        ui.button(c,A.Toggle,{d.x,d.y+214,135,ui.BUTTON_MD},"Revoke link",.Danger_Soft)
    }
}
