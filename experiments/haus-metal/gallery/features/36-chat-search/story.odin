package feature_36_chat_search
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Messages","Files","Links"}
icons := [?]cstring{"bubble.left","paperclip","link"}
people := [?]cstring{"Anyone","Blippy","Tiny"}
messages := [?][3]cstring{
    {"Review the product page","The badges are in.","Ready for review!"},
    {"Brief.md","Cove.png","Release notes.pdf"},
    {"https://haus.chat","https://haus.chat/docs","https://haus.chat/blog"},
}

story :: proc() -> catalog.Example {
    return {"Chat search","text.magnifyingglass","Filter the transcript by sender and open a result in context.",.Chat,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    p := catalog.inspector(c,r,s,names[:],"Content")
    catalog.hint(c,p,"↑ ↓","Select result")
    catalog.hint(c,p,"↩","Open result",1)
    catalog.hint(c,p,"Esc","Back to search",2)
    b := ui.center(r.preview,min(f32(466),r.preview.w-42),303)
    catalog.edit(c,{b.x,b.y,b.w-155,38},"Search #product",.Search,.Search,trailing=27)
    if s.typed!=0 { ui.icon_button(c,{b.x+b.w-190,b.y+3,32,32},"Clear search","xmark.circle.fill",A.Clear) }
    catalog.select_menu(c,{b.x+b.w-144,b.y,144,38},"From",people[:],s.order,.Order)
    y := b.y+62
    entries := messages[s.variant]
    for name,i in entries {
        ui.candidate(c,name,i32(i))
        person := i==1 ? 1 : 2
        if !catalog.matched(s,i) || s.order!=0 && s.order!=i32(person) { continue }
        row := ui.box(b.x,y,b.w,66)
        ui.item(c,{b.x+12,y,b.w-24,66},name,people[person],icons[s.variant],.Neutral,26)
        ui.symbol(c,{b.x+b.w-32,y,24,66},"chevron.right",.Muted,11)
        ui.target(c,row,name,A.Panel,i32(i)+1,.Row)
        ui.menu_item(c,"Show in chat",A.Panel,i32(i)+1)
        ui.menu_item(c,"Copy",A.Copy)
        ui.separator(c,b,y+68-b.y)
        y += 70
    }
    if y==b.y+62 { ui.empty(c,b,"magnifyingglass","No matches","Try a different sender or query.") }
    if s.panel!=0 {
        d := catalog.dialog(c,r,"Result in #product",438,248)
        ui.label(c,{d.x,d.y,d.w-40,32},"#product",.Subtitle)
        ui.icon_button(c,{d.x+d.w-32,d.y,32,32},"Close result","xmark",A.Panel)
        ui.divider(c,{d.x,d.y+46,d.w,23},"Today")
        ui.photo(c,{d.x,d.y+112,30,30},s.panel==2 ? "blippy" : "tiny",ui.identity_radius(30))
        ui.label(c,{d.x+54,d.y+87,200,22},s.panel==2 ? "Blippy" : "Tiny",.Label,.Accent_Text)
        ui.bubble(c,{d.x+42,d.y+112,d.w-42,54},entries[s.panel-1],A.Copy,0,false)
    }
}
