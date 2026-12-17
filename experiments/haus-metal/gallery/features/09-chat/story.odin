package feature_09_chat
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Project","Captain","Reply","Offline"}
icons := [?]cstring{"number","person.crop.circle","arrowshape.turn.up.left","wifi.slash"}

story :: proc() -> catalog.Example {
    return {"AI chat","bubble.left.and.bubble.right","Select a message, reply, react or send a local draft to Blippy.",.Chat,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    p := catalog.inspector(c,r,s,names[:],"Conversation","Show reactions")
    catalog.hint(c,p,"↩","Send")
    catalog.hint(c,p,"⇧↩","New line",1)
    catalog.hint(c,p,"⌃↩","Message menu",2)
    b := ui.inset(r.preview,18)
    ui.divider(c,{b.x,b.y,b.w,22},"Today")
    ui.bubble(c,{b.x+b.w-244,b.y+34,244,39},"How’s the sidebar looking?",A.Copy,0,true)
    y := b.y+117
    left := b.x+ui.AVATAR+ui.AVATAR_GAP
    ui.photo(c,{b.x,y,ui.AVATAR,ui.AVATAR},"blippy",9)
    ui.label(c,{left+ui.BUBBLE_X,y-25,150,22},"Blippy",.Label,.Accent_Text)
    answer:cstring = s.variant==1 ? "I kept your pins." : "The unread badges are in."
    width:f32 = s.variant==1 ? 170 : 238
    ui.bubble(c,{left,y,width,39},answer,A.Copy,0,false)
    message_menu(c,s)
    x := left+6+width
    ui.icon_button(c,{x,y+2,34,34},"Reply","arrowshape.turn.up.left",A.Reply,1,.Muted)
    ui.icon_button(c,{x+36,y+2,34,34},"React","face.smiling",A.Panel,1,.Muted)
    ui.icon_button(c,{x+72,y+2,34,34},"Message actions","ellipsis",A.Menu,4,.Muted,role=.Popup)
    message_menu(c,s)
    if catalog.flag(s,2) { ui.symbol(c,{b.x+111,y-26,20,22},"pin.fill",.Muted,11) }
    if s.copied==1 { ui.label(c,{b.x+139,y-26,120,24},"Copied",.Caption,.Muted) }
    catalog.reaction_strip(c,{left,y+44,b.x+b.w-left,26},s)
    h := catalog.composer_height(s)
    input := ui.box(b.x,b.y+b.h-h,b.w,h)
    offline := s.variant==3 && !catalog.flag(s,4)
    if s.variant==0 && (s.sent==0 || input.y-y > 210) {
        height := min(f32(128),input.y-y-98)
        image := ui.box(left,y+80,height*4/3,height)
        if s.sent!=0 { image.w,image.h = 64,48 }
        ui.photo(c,image,"cove-avatar-experiment",9)
        ui.target(c,image,"Cove.png",A.Panel,2)
        ui.menu_item(c,"Preview",A.Panel,2)
        ui.menu_item(c,"Copy name",A.Copy,0)
    } else if s.sent==0 && s.variant==1 {
        ui.effect(c,{b.x+45,y+108,34,14},.Thinking)
        ui.label(c,{b.x+90,y+102,180,24},"Blippy is typing",.Detail,.Muted)
    } else if s.sent==0 && s.variant==2 {
        ui.label(c,{b.x,y+84,b.w,22},"You replied to Blippy",.Caption,.Muted,.Right)
        ui.bubble(c,{b.x+b.w-141,y+110,141,39},"Let’s ship it.",A.Copy,0,true)
    } else if offline {
        ui.chip(c,{b.x,y+94,188,28},"Offline · draft saved",.Warning,"wifi.slash")
        ui.button(c,A.Flag,{b.x+202,y+94,118,28},"Reconnect",.Outline,value=4)
    }
    catalog.composer(c,input,s,placeholder=s.variant==1 ? "Message Blippy" : "Message #product",offline=offline)
    if s.sent!=0 {
        keep_image := s.variant==0 && input.y-y > 210
        available := min(f32(125),input.y-y-(keep_image ? 146 : 88))
        catalog.receipt(c,r,{b.x+b.w-350,input.y-available-12,350,available},s)
    }
    catalog.history(c,r,s)
    if s.panel==1 { catalog.reaction_picker(c,r,s) }
    if s.panel==2 {
        d := catalog.dialog(c,r,"Cove.png",436,366)
        ui.label(c,{d.x,d.y,d.w-36,32},"Cove.png",.Subtitle)
        ui.icon_button(c,{d.x+d.w-32,d.y,32,32},"Close preview","xmark",A.Panel)
        ui.photo(c,ui.center(d,272,272,24),"cove-avatar-experiment",10)
    }
}

message_menu :: proc(c:^ui.Canvas,s:catalog.State) {
    ui.menu_item(c,"Reply",A.Reply,1)
    ui.menu_item(c,"Add reaction…",A.Panel,1)
    ui.menu_item(c,catalog.flag(s,2) ? "Unpin" : "Pin message",A.Flag,2)
}
