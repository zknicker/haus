package feature_36_chat_search
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Messages","Files","Links"}
icons := [?]cstring{"bubble.left","paperclip","link"}
people := [?]cstring{"Anyone","Blippy","Tiny"}
avatars := [?]cstring{"","blippy","tiny"}
// The Mac host owns the query text, so every string that depends on state is static.
no_results := [?]cstring{"No results","No results from Blippy","No results from Tiny"}
senders := [?]i32{2,1,2}
details := [?]cstring{"Tiny · #product","Blippy · #product","Tiny · #product"}
messages := [?][3]cstring{
    {"Review the product page","The badges are in.","Ready for review!"},
    {"Brief.md","Cove.png","Release notes.pdf"},
    {"https://haus.chat","https://haus.chat/docs","https://haus.chat/blog"},
}

FILTERS :: 44
RESULTS :: 84

story :: proc() -> catalog.Example {
    return {"Chat search","text.magnifyingglass","Search this Server, filter by sender and open a result in context.",.Chat,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    p := catalog.inspector(c,r,s,names[:],"Content")
    catalog.hint(c,p,"↑ ↓","Select result")
    catalog.hint(c,p,"↩","Open result",1)
    catalog.hint(c,p,"Esc","Clear search",2)
    b := ui.center(r.preview,min(f32(466),r.preview.w-42),300)
    // Haus centers a 96-space by 8-space field. The clear target stays inside it, past the editor.
    fw := min(96*ui.SPACE,b.w)
    fx := b.x+(b.w-fw)/2
    catalog.edit(c,{fx,b.y,fw,8*ui.SPACE},"Search messages",.Search,.Search,trailing=20)
    searching := s.typed != 0
    if searching { ui.icon_button(c,{fx+fw-30,b.y+3,24,24},"Clear search","xmark",A.Clear,0,.Muted) }
    sender := clamp(s.order,0,i32(len(people)-1))
    if searching || sender != 0 {
        y := b.y+FILTERS
        ui.label(c,{b.x+4,y,40,24},"From",.Detail,.Muted)
        row := ui.box(b.x+44,y,0,24)
        catalog.inline_menu(c,&row,"From",people[:],sender,A.Order,"person.crop.circle")
        if sender != 0 { ui.button(c,A.Order,{b.x+b.w-104,y-2,104,ui.BUTTON_SM},"Clear filters",.Ghost) }
    }
    kind := clamp(s.variant,0,i32(len(messages)-1))
    entries := messages[kind]
    y := b.y+RESULTS
    for name,i in entries {
        // Candidates always exist so the first keystroke has something to match.
        ui.candidate(c,name,i32(i))
        if !searching || !catalog.matched(s,i) || sender != 0 && sender != senders[i] { continue }
        row := ui.box(b.x,y,b.w,66)
        ui.item(c,{b.x+12,y,b.w-24,66},name,details[i],icons[kind],.Neutral,26)
        ui.symbol(c,{b.x+b.w-32,y,24,66},"chevron.right",.Muted,11)
        ui.target(c,row,name,A.Panel,i32(i)+1,.Row)
        ui.menu_item(c,"Show in chat",A.Panel,i32(i)+1)
        ui.menu_item(c,"Copy",A.Copy)
        ui.separator(c,b,y+68-b.y)
        y += 70
    }
    if y == b.y+RESULTS {
        area := ui.box(b.x,b.y+RESULTS,b.w,b.h-RESULTS)
        switch {
        case !searching: ui.empty(c,area,"magnifyingglass","Search this Server","Messages in Projects, Tasks, and DMs.")
        case sender != 0: ui.empty(c,area,"magnifyingglass",no_results[sender],"Clear filters to search everyone.")
        case: ui.empty(c,area,"magnifyingglass",no_results[0],"Try a different word.")
        }
    }
    if s.panel >= 1 && s.panel <= i32(len(entries)) {
        i := s.panel-1
        who := senders[i]
        d := catalog.dialog(c,r,"Result in #product",438,248)
        ui.label(c,{d.x,d.y,d.w-40,32},"#product",.Subtitle)
        ui.icon_button(c,{d.x+d.w-32,d.y,32,32},"Close result","xmark",A.Panel)
        ui.divider(c,{d.x,d.y+46,d.w,23},"Today")
        ui.photo(c,{d.x,d.y+112,30,30},avatars[who],ui.identity_radius(30))
        ui.label(c,{d.x+54,d.y+87,200,22},people[who],.Label,.Accent_Text)
        ui.bubble(c,{d.x+42,d.y+112,d.w-42,54},entries[i],A.Copy,0,false)
    }
}
