package feature_52_identity
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Captain","Group","Fallback"}
icons := [?]cstring{"person.crop.circle","person.3","textformat"}
captains := [?]cstring{"Blippy","Tiny","Scout","Ada Lovelace","Cove, Reed"}
photos := [?]cstring{"blippy","tiny",nil,nil,nil}
fallbacks := [?]cstring{"BL","TI","SC","AL","+2"}

story :: proc() -> catalog.Example {
    return {"Avatars & badges","person.crop.circle.badge.checkmark","Compare Captain portraits, participant stacks, initials and unread counts.",.Content,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    b := ui.center(r.preview,280,152)
    if s.variant==1 {
        catalog.inspector(c,r,s,names[:],"Identity","Show overflow")
        count := s.toggle==1 ? len(captains) : 3
        stride:f32 = ui.AVATAR-ui.SPACE*2
        x := b.x+(b.w-ui.AVATAR-f32(count-1)*stride)/2
        ui.label(c,{b.x,b.y+18,b.w,24},"Captains with access",.Label,.Text,.Center)
        for i in 0..<count {
            a := ui.box(x+f32(i)*stride,b.y+60,ui.AVATAR,ui.AVATAR)
            ui.fill(c,ui.inset(a,-2),.Surface,ui.RADIUS*2+2)
            portrait(c,a,i,photos[i])
        }
        ui.label(c,{b.x,b.y+108,b.w,24},s.toggle==1 ? "6 Captains" : "3 Captains",.Detail,.Muted,.Center)
        return
    }
    p := catalog.inspector(c,r,s,names[:],"Identity","Show badge")
    ui.label(c,{p.x,p.y,p.w,26},"Unread count",.Label)
    ui.slider(c,A.Amount,{p.x,p.y+34,p.w,34},s.amount,"Unread")
    a := ui.box(b.x+b.w/2-34,b.y,68,68)
    portrait(c,a,0,s.variant==0 ? photos[0] : nil)
    if s.toggle!=0 && s.amount>0 {
        ui.badge(c,{a.x+a.w-19,a.y-5,36,22},s.amount)
    }
    ui.label(c,{b.x,b.y+90,b.w,28},captains[0],.Subtitle,.Text,.Center)
    ui.button(c,A.Amount,ui.center(b,142,ui.BUTTON_MD,68),s.amount==0 ? "Mark unread" : "Mark as read",.Secondary,value=s.amount==0 ? 3 : 0)
}

portrait :: proc(c:^ui.Canvas,a:ui.Box,index:int,photo:cstring) {
    radius := a.w==ui.AVATAR ? f32(ui.RADIUS*2) : ui.RADIUS*a.w/16
    if photo!=nil { ui.photo(c,a,photo,radius) }
    else {
        ui.fill(c,a,.Raised,radius)
        ui.label(c,a,fallbacks[index],a.w==ui.AVATAR ? .Caption : .Heading,.Text,.Center)
    }
    ui.push(c,{box=a,kind=.Readout,role=.Status,option=i32(A.Peek),text=captains[index]})
}
