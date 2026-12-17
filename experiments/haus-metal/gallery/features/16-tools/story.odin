package feature_16_tools
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Tool call","Reasoning","Sources","Failure"}
icons := [?]cstring{"terminal","list.bullet","link","xmark.circle"}
sources := [?]cstring{"Release notes · Haus","Design review · #product"}
details := [?]cstring{"The sidebar now groups Tasks under Projects.","The new mark uses the foreground color."}

story :: proc() -> catalog.Example {
    return {"Tools & sources","wrench.and.screwdriver","Explore work, tool output and citations without losing the conversation.",.Chat,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    p := catalog.inspector(c,r,s,names[:],"Content")
    catalog.hint(c,p,"↩","Expand")
    b := ui.center(r.preview,min(f32(437),r.preview.w-56),282)
    ui.photo(c,{b.x,b.y,30,30},"tiny",9)
    ui.label(c,{b.x+39,b.y,b.w-40,30},"Tiny",.Label,.Accent_Text)
    h := ui.box(b.x,b.y+46,b.w,40)
    titles := [?]cstring{"Ran a command · 2s","Worked for 38s · 3 steps","2 sources","Command failed · 2s"}
    ui.disclosure(c,h,titles[s.variant],A.Trigger,0,s.trigger == 0)
    if s.variant==1 || s.variant==2 { ui.disclosure_body(c,{b.x,h.y+h.h,b.w,s.variant==1 ? 172 : 154},A.Trigger,0) }
    if s.trigger != 0 { return }
    y := h.y+50
    if s.variant == 1 {
        steps := [?]cstring{"Read the component inventory","Checked the sidebar","Compared theme tokens"}
        for title,i in steps {
            ui.item(c,{b.x+10,y+f32(i)*54,b.w-20,51},title,"Complete","checkmark",.Success)
        }
    } else if s.variant == 2 {
        for title,i in sources {
            row := ui.box(b.x,y+f32(i)*44,b.w,40)
            ui.list_row(c,row,title,"link",A.Select,i32(i),s.selection==i32(i))
            ui.menu_item(c,"Copy title",A.Copy,0)
        }
        ui.label(c,{b.x+14,y+104,b.w-28,40},details[s.selection],.Detail,.Muted)
    } else {
        ui.fill(c,{b.x,y,b.w,98},.Secondary,14)
        error := s.variant==3 && !catalog.flag(s,2)
        text:cstring = error ? "$ bun test\n1 failed · sidebar unread" : "$ bun test\n5 passed · 0 failed"
        ui.readable(c,{b.x+16,y+17,b.w-80,63},text,A.Copy,i32(catalog.Copy.Snippet))
        ui.menu_item(c,"Copy output",A.Copy,i32(catalog.Copy.Snippet))
        ui.icon_button(c,{b.x+b.w-46,y+12,34,34},"Copy output",s.copied==1 ? "checkmark" : "doc.on.doc",A.Copy,i32(catalog.Copy.Snippet))
        if error { ui.button(c,A.Flag,{b.x,y+120,94,ui.BUTTON_MD},"Retry",.Outline,value=2) }
    }
}
