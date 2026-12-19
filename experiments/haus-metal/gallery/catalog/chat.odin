package catalog
import "kit:ui"

chat :: proc(c:^ui.Canvas,r:Regions,s:State,embedded:bool = false) {
    b := ui.inset(r.preview,18)
    h := composer_height(s)
    input := ui.box(b.x,b.y+b.h-h,b.w,h)
    // Keep the composer and latest reply clear of one another as a draft grows.
    reserve:f32 = s.sent>0 ? 160 : 80
    offset := min(f32(117),b.h-h-reserve)
    if embedded && offset < (s.sent>1 ? 74 : 36) {
        composer(c,input,s,placeholder="Message Blippy")
        history(c,r,s,embedded=true,compact=true)
        return
    }
    y := b.y+(embedded ? offset : 117)
    if y-b.y>=117 {
        if !embedded || s.sent<2 { ui.divider(c,{b.x,b.y,b.w,22},"Today") }
        question :cstring = "How’s the sidebar looking?"
        q := c.measure(question,14*c.text_scale)+2*ui.BUBBLE_X
        ui.bubble(c,{b.x+b.w-q,b.y+34,q,38},question,Action.Copy,0,true)
    }
    left := b.x+ui.AVATAR+ui.AVATAR_GAP
    ui.photo(c,{b.x,y,ui.AVATAR,ui.AVATAR},"blippy",ui.identity_radius(ui.AVATAR))
    ui.label(c,{left+ui.BUBBLE_X,y-25,76,22},"Blippy",.Label,.Accent_Text)
    answer:cstring = s.variant==1 ? "I kept your pins." : "The unread badges are in."
    width := c.measure(answer,14*c.text_scale)+2*ui.BUBBLE_X
    bubble := ui.box(left,y,width,max(2*ui.BUBBLE_RADIUS,2*ui.BUBBLE_Y+21*c.text_scale))
    ui.bubble(c,bubble,answer,Action.Copy,i32(Copy.Message),false,contextual=true)
    ui.menu_item(c,"Message actions",Action.Panel,3,popup=true)
    toolbar(c,s,bubble,b.x+b.w)
    if s.copied==1 { ui.label(c,{b.x+b.w-66,y+46,66,24},"Copied",.Caption,.Muted,.Right) }
    more := reaction_strip(c,{left,y+39,b.x+b.w-left,26},s)
    offline := s.variant==3 && !flag(s,4)
    if s.variant==0 && (s.sent==0 || input.y-y > 210) {
        height := min(f32(ui.MEDIA_HEIGHT),input.y-y-98)
        image := ui.box(left,y+80,height*ui.MEDIA_WIDTH/ui.MEDIA_HEIGHT,height)
        if s.sent!=0 { image.w,image.h = 64,48 }
        ui.photo(c,image,"cove-avatar-experiment",ui.RADIUS*1.5)
        ui.target(c,image,"Cove.png",Action.Panel,2,radius=ui.RADIUS*1.5)
        ui.menu_item(c,"Preview",Action.Panel,2)
        ui.menu_item(c,"Copy name",Action.Copy,0)
    } else if s.sent==0 && s.variant==1 && input.y-y>132 {
        ui.effect(c,{b.x+45,y+108,34,14},.Thinking)
        ui.label(c,{b.x+90,y+102,180,24},"Blippy is typing",.Detail,.Muted)
    } else if s.sent==0 && s.variant==2 {
        ui.label(c,{b.x,y+84,b.w,22},"You replied to Blippy",.Caption,.Muted,.Right)
        ui.bubble(c,{b.x+b.w-141,y+110,141,39},"Let’s ship it.",Action.Copy,0,true,key=1)
    } else if offline {
        ui.chip(c,{b.x,y+94,188,28},"Offline · draft saved",.Warning,"wifi.slash")
        ui.button(c,Action.Flag,{b.x+202,y+94,118,28},"Reconnect",.Outline,value=4)
    }
    composer(c,input,s,placeholder=s.variant==1 ? "Message Blippy" : "Message #product",offline=offline)
    if s.sent!=0 {
        keep_image := s.variant==0 && input.y-y > 210
        available := min(f32(125),input.y-y-(keep_image ? 146 : 88))
        receipt_width := min(f32(350),b.w-38)
        receipt(c,r,{b.x+b.w-receipt_width,input.y-available-12,receipt_width,available},s)
    }
    history(c,r,s,embedded)
    if s.panel==1 { reaction_picker(c,r,s,more) }
    if s.panel==3 || s.panel==4 { message_menu(c,r,s,bubble) }
    if s.panel==5 {
        d := dialog(c,r,"Turn details",394,188)
        ui.label(c,{d.x,d.y,d.w-42,32},"Turn details",.Subtitle)
        ui.icon_button(c,{d.x+d.w-32,d.y,32,32},"Close details","xmark",Action.Panel)
        ui.item(c,{d.x,d.y+48,d.w,54},"Blippy",answer,"bubble.left")
        ui.label(c,{d.x,d.y+106,d.w,24},"Local example · No execution trace",.Detail,.Muted)
    }
    if s.panel==2 {
        d := dialog(c,r,"Cove.png",436,366)
        ui.label(c,{d.x,d.y,d.w-36,32},"Cove.png",.Subtitle)
        ui.icon_button(c,{d.x+d.w-32,d.y,32,32},"Close preview","xmark",Action.Panel)
        ui.photo(c,ui.center(d,272,272,24),"cove-avatar-experiment",ui.RADIUS*0.75)
    }
}

toolbar :: proc(c:^ui.Canvas,s:State,b:ui.Box,right:f32) {
    pill := ui.box(min(b.x+60,right-150),b.y-34,150,30)
    group := ui.reveal(c,{b.x-ui.AVATAR-ui.AVATAR_GAP,pill.y,ui.AVATAR+ui.AVATAR_GAP+min(right-b.x,max(b.w,212)),b.h+34})
    ui.message_toolbar(c,pill,s.reactions,Action.React,Action.Copy,Action.Reply,i32(Copy.Message))
    ui.end_reveal(c,group)
}

message_menu :: proc(c:^ui.Canvas,r:Regions,s:State,bubble:ui.Box) {
    origin := ui.box(bubble.x+s.anchor_x,bubble.y+s.anchor_y,0,0)
    more := ui.message_menu(c,window(r),origin,s.reactions,Action.React,Action.Copy,Action.Reply,Action.Panel,Action.Panel,
                            i32(Copy.Message),details=true)
    if s.panel==4 { reaction_picker(c,r,s,more) }
}
