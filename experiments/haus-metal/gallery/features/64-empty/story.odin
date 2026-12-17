package feature_64_empty
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Empty","Loading","No results","Offline","Page error"}
icons := [?]cstring{"tray","circle.dotted","magnifyingglass","wifi.slash","exclamationmark.circle"}
titles := [?]cstring{"No Tasks yet","Loading","No matches","You’re offline"}
details := [?]cstring{"Start with a small question.","","Try removing a filter.","New messages will arrive when you reconnect."}
actions := [?]cstring{"New Task","Finish","Clear filters","Reconnect"}

story :: proc() -> catalog.Example {
    return {"Empty & loading","square.dashed","Check initial load, a blank workspace, no results and recovery.",.Feedback,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    _ = catalog.inspector(c,r,s,names[:],"Screen")
    if s.variant == 4 {
        route_error(c,ui.center(r.preview,min(f32(404),r.preview.w-52),294),s)
        return
    }
    b := ui.center(r.preview,min(f32(404),r.preview.w-52),242,-14)
    if s.variant==1 {
        transcript_loading(c,b,s)
    } else if s.trigger != 0 {
        ui.item(c,ui.center(b,b.w,56),"Review the latest build","Tiny · Just now","checklist",.Success)
        ui.button(c,A.Trigger,ui.center(b,106,ui.BUTTON_MD,80),"Reset list",.Secondary)
    } else {
        ui.empty(c,b,icons[s.variant],titles[s.variant],details[s.variant])
        ui.button(c,A.Trigger,ui.center(b,128,ui.BUTTON_MD,102),actions[s.variant],.Secondary)
    }
}

transcript_loading :: proc(c:^ui.Canvas,b:ui.Box,s:catalog.State) {
    rows := [?]cstring{"Review the latest build","Share the release notes","Check both themes"}
    authors := [?]cstring{"Tiny · Just now","Blippy · 2 minutes ago","Tiny · 4 minutes ago"}
    if s.trigger!=0 {
        for title,i in rows {
            ui.item(c,{b.x,b.y+f32(i)*58,b.w,50},title,authors[i],"checklist",.Neutral)
        }
        ui.button(c,A.Trigger,ui.center(b,106,ui.BUTTON_MD,114),"Reset list",.Secondary)
        return
    }
    for i in 0..<3 {
        y := b.y+f32(i)*58
        ui.fill(c,{b.x,y,39,39},.Raised,ui.identity_radius(39))
        ui.fill(c,{b.x+54,y+3,b.w*0.42,12},.Raised,ui.RADIUS*0.5)
        ui.fill(c,{b.x+54,y+24,b.w*0.66,10},.Raised,ui.RADIUS*0.5)
    }
    loader := ui.center(b,20,20,70)
    if s.paused==0 && s.reduce_motion==0 { ui.effect(c,loader,.Spinner) }
    else { ui.symbol(c,loader,"circle.dotted",.Muted,15) }
    ui.push(c,{box=loader,kind=.Readout,text="Loading chat transcript",role=.Status})
    ui.button(c,A.Trigger,ui.center(b,124,ui.BUTTON_MD,114),"Finish loading",.Secondary)
}

route_error :: proc(c:^ui.Canvas,b:ui.Box,s:catalog.State) {
    if s.selection != 0 {
        ui.empty(c,b,"bubble.left.and.bubble.right","Chats","Choose a conversation.")
        return
    }
    ui.empty(c,{b.x,b.y-4,b.w,142},"exclamationmark.circle","Oops, Something Went Wrong","The rest of Haus is still available.",.Danger)
    buttons := ui.center({b.x,b.y+135,b.w,36},266,ui.BUTTON_MD)
    ui.button(c,A.Step,{buttons.x,buttons.y,116,buttons.h},"Try Again",value=1)
    ui.button(c,A.Select,{buttons.x+126,buttons.y,140,buttons.h},"Back to Chats",.Outline,value=1)
    opened := s.trigger != 0
    ui.disclosure(c,ui.center({b.x,b.y+190,b.w,34},174,34),"Technical Details",A.Trigger,0,opened)
    detail := ui.box(b.x,b.y+229,b.w,48)
    ui.disclosure_body(c,detail,A.Trigger,0)
    if opened {
        ui.fill(c,detail,.Secondary,ui.RADIUS*2)
        ui.label(c,ui.inset(detail,12),s.step == 0 ? "500 Request failed" : "503 Service unavailable",.Mono,.Muted)
    }
}
