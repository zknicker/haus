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
    ui.photo(c,{b.x,b.y,30,30},"tiny",ui.identity_radius(30))
    ui.label(c,{b.x+39,b.y,b.w-40,30},"Tiny",.Label,.Accent_Text)
    h := ui.box(b.x,b.y+46,b.w,40)
    titles := [?]cstring{"Ran a command · 2s","Worked for 38s · 3 steps","2 sources","Command failed · 2s"}
    ui.disclosure(c,h,titles[s.variant],A.Trigger,0,s.trigger == 0)
    if s.variant==1 || s.variant==2 {
        height: f32 = s.variant==2 ? 166 : catalog.flag(s,1) ? 190 : 154
        ui.disclosure_body(c,{b.x,h.y+h.h,b.w,height},A.Trigger,0)
    }
    if s.trigger != 0 { return }
    y := h.y+50
    if s.variant == 1 {
        tool_group(c,{b.x,y,b.w,190},s)
    } else if s.variant == 2 {
        source_list(c,r,{b.x,y,b.w,154},s)
    } else {
        ui.fill(c,{b.x,y,b.w,98},.Secondary,ui.RADIUS*1.5)
        error := s.variant==3 && !catalog.flag(s,2)
        text:cstring = error ? "$ bun test\n1 failed · sidebar unread" : "$ bun test\n5 passed · 0 failed"
        ui.readable(c,{b.x+16,y+17,b.w-80,63},text,A.Copy,i32(catalog.Copy.Snippet))
        ui.menu_item(c,"Copy output",A.Copy,i32(catalog.Copy.Snippet))
        ui.icon_button(c,{b.x+b.w-46,y+12,34,34},"Copy output",s.copied==1 ? "checkmark" : "doc.on.doc",A.Copy,i32(catalog.Copy.Snippet))
        if error { ui.button(c,A.Flag,{b.x,y+120,94,ui.BUTTON_MD},"Retry",.Outline,value=2) }
    }
}

tool_group :: proc(c:^ui.Canvas,b:ui.Box,s:catalog.State) {
    open := catalog.flag(s,1)
    ui.disclosure(c,{b.x+6,b.y,b.w-12,32},"Read the component inventory",A.Flag,1,open)
    y := b.y+33
    if open {
        ui.fill(c,{b.x+16,y,b.w-24,61},.Secondary,ui.RADIUS*1.5)
        ui.readable(c,{b.x+28,y+7,b.w-84,46},"$ bun run docs:list\nFound the Gallery and Strata guides.",A.Copy,i32(catalog.Copy.Snippet))
        ui.menu_item(c,"Copy output",A.Copy,i32(catalog.Copy.Snippet))
        ui.icon_button(c,{b.x+b.w-43,y+7,28,28},"Copy output",
            s.copied==1 ? "checkmark" : "doc.on.doc",A.Copy,i32(catalog.Copy.Snippet))
        y += 65
    }
    ui.item(c,{b.x+10,y,b.w-20,40},"Checked the sidebar","Complete","checkmark",.Success)
    ui.item(c,{b.x+10,y+41,b.w-20,40},"Compared theme tokens","Complete","checkmark",.Success)
}

source_list :: proc(c:^ui.Canvas,r:catalog.Regions,b:ui.Box,s:catalog.State) {
    for title,i in sources {
        row := ui.box(b.x,b.y+f32(i)*44,b.w,40)
        ui.list_row(c,row,title,"link",A.Select,i32(i),s.selection==i32(i))
        ui.menu_item(c,"Copy title",A.Copy,0)
        ui.menu_item(c,"Preview source",A.Panel,i32(i+1))
        if i == 0 { ui.menu_item(c,"Copy link",A.Copy,i32(catalog.Copy.Link)) }
    }
    ui.label(c,{b.x+14,b.y+92,b.w-28,29},details[s.selection],.Detail,.Muted)
    ui.button(c,A.Panel,{b.x+14,b.y+126,126,ui.BUTTON_MD},"Preview source",.Ghost,value=s.selection+1)
    if s.panel == 0 { return }
    d := catalog.dialog(c,r,"Source preview",390,182)
    i := s.panel-1
    origins := [?]cstring{"https://haus.chat/changelog","#product"}
    ui.item(c,{d.x,d.y,d.w,56},sources[i],origins[i],i==0 ? "globe" : "number",.Accent)
    ui.label(c,{d.x,d.y+68,d.w,25},details[i],.Detail)
    ui.button(c,A.Panel,{d.x+d.w-92,d.y+d.h-30,92,ui.BUTTON_MD},"Close",.Secondary)
}
