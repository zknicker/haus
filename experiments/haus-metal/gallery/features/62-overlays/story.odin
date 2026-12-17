package feature_62_overlays
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Dialog","Alert dialog","Sheet","Popover"}
icons := [?]cstring{"square.and.pencil","trash","sidebar.right","ellipsis.bubble"}

story :: proc() -> catalog.Example {
    return {"Dialogs & sheets","rectangle.on.rectangle","Open a dialog, confirm a destructive action or edit a sheet.",.Feedback,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    p := catalog.inspector(c,r,s,names[:],"Overlay")
    catalog.hint(c,p,"Tab","Move within")
    catalog.hint(c,p,"Esc","Dismiss",1)
    titles := [?]cstring{"Rename Project","Delete Project","Preferences","Details"}
    if s.notice != 0 || s.sent != 0 {
        ui.label(c,ui.center(r.preview,312,28,-48),s.sent!=0 ? "Project renamed" : s.variant==1 ? "Project deleted" : "Saved",.Subtitle,.Text,.Center)
        if s.sent!=0 { ui.value(c,ui.center(r.preview,210,32,-8),"submitted",0) }
        ui.button(c,A.Reset,ui.center(r.preview,140,ui.BUTTON_MD,44),"Start over",.Secondary)
        return
    }
    button := ui.center(r.preview,168,34)
    ui.button(c,A.Panel,button,titles[s.variant],s.variant==1 ? .Danger_Soft : .Secondary,value=1)
    if s.panel==0 { return }
    if s.variant==3 {
        pop := ui.center(r.preview,278,126,-90)
        ui.modal(c,{0,0,0,0},"Project details")
        ui.card(c,pop)
        ui.item(c,{pop.x+16,pop.y+14,pop.w-32,50},"#product","3 members","number",.Accent)
        ui.button(c,A.Panel,{pop.x+16,pop.y+78,100,ui.BUTTON_MD},"Close",.Secondary)
        return
    }
    if s.variant==2 {
        edge := r.bar.x+r.bar.w
        height := r.variants.y+r.variants.h+24
        ui.modal(c,{0,0,edge,height},"Preferences")
        b := ui.box(edge-356,12,344,height-24)
        ui.card(c,b)
        d := ui.inset(b,20)
        ui.label(c,{d.x,d.y,232,34},"Preferences",.Subtitle)
        ui.icon_button(c,{d.x+d.w-34,d.y,34,34},"Close sheet","xmark",A.Panel)
        ui.switcher(c,A.Flag,{d.x,d.y+60,d.w,42},"Notifications",!catalog.flag(s,1),value=1)
        ui.switcher(c,A.Flag,{d.x,d.y+110,d.w,42},"Sounds",catalog.flag(s,2),value=2)
        ui.button(c,A.Notice,{d.x+d.w-110,d.y+d.h-34,110,32},"Done",value=1)
        return
    }
    alert := s.variant==1
    d := catalog.dialog(c,r,titles[s.variant],404,200)
    ui.label(c,{d.x,d.y,d.w,28},alert ? "Delete this Project?" : "Rename Project",.Subtitle)
    if alert { ui.label(c,{d.x,d.y+49,d.w,28},"This removes the sample Project.",.Body,.Muted) }
    else { catalog.edit(c,{d.x,d.y+47,d.w,40},"Project name",.Field) }
    ui.button(c,A.Panel,{d.x+d.w-196,d.y+d.h-33,90,32},"Cancel",.Secondary)
    save := ui.box(d.x+d.w-98,d.y+d.h-33,98,32)
    if alert { ui.button(c,A.Notice,save,"Delete",.Danger,value=1) }
    else { catalog.submit(c,save,"Save",s.typed > 0) }
}
