package feature_42_fields
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Name","Description","Validation","Code"}
icons := [?]cstring{"person","text.alignleft","exclamationmark.circle","number"}

story :: proc() -> catalog.Example {
    return {"Text fields","character.cursor.ibeam","Use a single-line field, multiline text, validation or a one-time code.",.Controls,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    p := catalog.inspector(c,r,s,names[:],"Field type","Enabled")
    catalog.hint(c,p,"⌘A","Select all")
    catalog.hint(c,p,"⌘Z","Undo",1)
    b := ui.center(r.preview,min(f32(376),r.preview.w-56),s.variant==1 ? 206 : 150)
    code := s.variant==3
    labels := [?]cstring{"Project name","Description","Captain name","Verification code"}
    placeholders := [?]cstring{"Enter a name","What is this Project for?","Enter at least 3 characters","6-digit code"}
    ui.label(c,{b.x,b.y,b.w,22},labels[s.variant],.Label)
    invalid := s.variant==2 && s.typed<3 || code && s.typed>0 && s.typed!=6
    kind := s.variant==1 ? catalog.Input.Notes : code ? catalog.Input.One_Time_Code : catalog.Input.Field
    catalog.edit(c,{b.x,b.y+29,b.w,b.h-112},placeholders[s.variant],kind,s.variant==1 ? .Editor : .Field,invalid,s.toggle==0)
    if s.sent != 0 {
        ui.symbol(c,{b.x,b.y+b.h-76,20,24},"checkmark.circle.fill",.Success,15)
        ui.value(c,{b.x+26,b.y+b.h-76,b.w-26,24},"submitted",0,.Detail)
    } else {
        hint:cstring = code ? "Type six digits to continue." : invalid ? "Use at least three characters." : "Only visible in this example."
        ui.label(c,{b.x,b.y+b.h-76,b.w,24},hint,.Detail,invalid ? .Danger_Text : .Muted)
    }
    catalog.submit(c,{b.x+b.w-108,b.y+b.h-30,108,ui.BUTTON_MD},code ? "Verify" : "Save",s.toggle!=0 && s.typed>0 && !invalid)
}
