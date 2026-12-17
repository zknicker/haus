package feature_52_identity
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Captain","Group","Fallback"}
icons := [?]cstring{"person.crop.circle","person.3","textformat"}
photos := [?]cstring{"blippy","tiny","owner"}

story :: proc() -> catalog.Example {
    return {"Avatars & badges","person.crop.circle.badge.checkmark","Compare Captain portraits, participant stacks, initials and unread counts.",.Content,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    p := catalog.inspector(c,r,s,names[:],"Identity","Show badge")
    ui.label(c,{p.x,p.y,p.w,26},"Unread count",.Label)
    ui.slider(c,A.Amount,{p.x,p.y+34,p.w,34},s.amount,"Unread")
    b := ui.center(r.preview,280,152)
    count := s.variant==1 ? 3 : 1
    for i in 0..<count {
        a := ui.box(b.x+b.w/2-34+f32(i)*60-(count==3 ? 60 : 0),b.y,68,68)
        ui.fill(c,ui.inset(a,-3),.Surface,22)
        if s.variant==2 { ui.fill(c,a,.Soft,18); ui.label(c,a,"BK",.Heading,.Accent_Text,.Center) }
        else { ui.photo(c,a,photos[i],18) }
        if s.toggle!=0 && s.amount>0 && i==count-1 {
            ui.badge(c,{a.x+a.w-19,a.y-5,32,22},s.amount)
        }
    }
    ui.label(c,{b.x,b.y+90,b.w,28},s.variant==1 ? "3 participants" : "Blippy",.Subtitle,.Text,.Center)
    ui.button(c,A.Amount,ui.center(b,142,ui.BUTTON_MD,68),s.amount==0 ? "Mark unread" : "Mark as read",.Secondary,value=s.amount==0 ? 3 : 0)
}
