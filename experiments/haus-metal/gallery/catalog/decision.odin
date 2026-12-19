package catalog
import "kit:ui"

Decision :: enum { Open, Writing, Answered, Withdrawn, Closed }
question :: "When should we send the invite?"
evidence :: "The beta is ready for the first 25 people."
answer_height :: 106 // HeroUI Pro medium PromptInput with its toolbar.
decision_options := [?]cstring{"Friday afternoon","Monday morning"}

decision :: proc(c:^ui.Canvas,area:ui.Box,s:State,status:Decision) {
    writing := (status==.Writing) != (s.trigger!=0)
    answered := s.notice!=0 || s.sent!=0 || status==.Answered
    resolved := answered || status==.Closed || status==.Withdrawn
    w := min(area.w-40,(resolved || writing ? 272 : 393)*c.text_scale)
    h:f32 = resolved ? 66 : writing ? 99 + answer_height : 94
    reply_height := clamp(f32(s.receipt_height)+2*ui.BUBBLE_Y,38,min(area.h-146,162))
    b := ui.center(area,w,h,answered ? -(reply_height+12)/2 : 10)
    ui.photo(c,{b.x,b.y-36,24,24},"blippy",ui.identity_radius(24))
    ui.label(c,{b.x+32,b.y-36,160,24},"Blippy",.Label,.Accent_Text)
    ui.fill(c,b,.Agent_Bubble,ui.BUBBLE_RADIUS,.Round)
    d := ui.box(b.x+ui.BUBBLE_X,b.y+9,w-2*ui.BUBBLE_X,h-18)
    ui.label(c,{d.x,d.y,d.w,20},question)
    if resolved {
        outcome:cstring = answered ? "Answered by you" : status==.Withdrawn ? "Withdrawn by Blippy" : "Closed · the chat was archived"
        ui.label(c,{d.x,d.y+25,d.w,21},outcome,.Detail,.Muted)
        if answered {
            reply := ui.box(b.x,b.y+b.h+12,b.w,reply_height)
            if s.sent!=0 { ui.bubble(c,reply,"Sent message",Action.Copy,i32(Copy.Sent),true) }
            else { ui.bubble(c,reply,decision_options[s.notice==2 ? 1 : 0],Action.Copy,0,true) }
        }
        return
    }
    ui.label(c,{d.x,d.y+24,d.w,20},evidence,.Detail,.Muted)
    if writing {
        answer_field(c,{d.x,d.y+52,d.w,answer_height},s)
        ui.button(c,Action.Trigger,{d.x,d.y+52+answer_height+4,68,ui.BUTTON_SM},"Cancel",.Ghost)
    } else {
        choices(c,{d.x,d.y+52,d.w,ui.BUTTON_SM},false)
    }
}

inbox_decision :: proc(c:^ui.Canvas,area:ui.Box,s:State) {
    writing := (s.variant==1) != (s.trigger!=0)
    height:f32 = 118 + ui.BUTTON_MD + 16
    if writing { height += 12 + answer_height }
    b := ui.center(area,min(area.w-40,676),height)
    ui.card(c,b)
    ui.fill(c,{b.x+ui.SPACE,b.y+ui.SPACE,b.w-ui.SPACE*2,40},.Soft,ui.RADIUS*3-ui.SPACE)
    ui.photo(c,{b.x+15,b.y+14,20,20},"blippy",ui.identity_radius(20))
    ui.label(c,{b.x+45,b.y+4,b.w-60,40},question,.Label)
    d := ui.inset(b,16)
    ui.label(c,{d.x,b.y+54,d.w-122,22},"Blippy · #product · just now",.Detail,.Muted)
    link := ui.box(d.x+d.w-98,b.y+52,98,26)
    ui.label(c,{link.x,link.y,82,26},"Open chat",.Detail,.Muted,.Right)
    ui.symbol(c,{link.x+85,link.y,13,26},"arrow.up.right",.Muted,10)
    ui.target(c,link,"Open chat",Action.Select,1,.Link)
    ui.label(c,{d.x,b.y+86,d.w,22},evidence,.Detail)
    choices(c,{d.x,b.y+118,d.w,ui.BUTTON_MD},true)
    if writing { answer_field(c,{d.x,b.y+130+ui.BUTTON_MD,d.w,answer_height},s) }
}

answer_field :: proc(c:^ui.Canvas,b:ui.Box,s:State) {
    ui.prompt(c,b,"Reply to Blippy",Action.Edit,Action.Submit,i32(Input.Answer),
        s.typed>0 ? .Ready : .Empty,send_name="Send answer")
}

choices :: proc(c:^ui.Canvas,b:ui.Box,inbox:bool) {
    x := b.x
    for name,i in decision_options {
        w := c.measure(name,13*c.text_scale)+2*ui.SPACE*2.25+(inbox ? 28 : 0)
        choice := ui.box(x,b.y,w,b.h)
        ui.fill(c,choice,inbox ? .Raised : i==0 ? .Soft : .Decision_Option,ui.BUTTON_RADIUS)
        if inbox { ui.label(c,{x+6,b.y,18,b.h},i==0 ? "1" : "2",.Detail,.Muted,.Center) }
        offset:f32 = inbox ? 28 : 0
        ui.label(c,{x+offset,b.y,w-offset,b.h},name,.Detail,inbox ? .Text : .Accent,.Center)
        ui.target(c,choice,name,inbox ? Action.Answer : Action.Notice,i32(i)+1)
        x += w+ui.SPACE*1.5
    }
    if inbox {
        ui.icon_button(c,{b.x+b.w-b.h,b.y,b.h,b.h},"Something else","ellipsis.bubble",Action.Trigger,0,.Muted)
    } else {
        reply := ui.box(x,b.y,b.x+b.w-x,b.h)
        ui.fill(c,reply,.Decision_Option,ui.BUTTON_RADIUS)
        ui.label(c,{x,b.y,reply.w-19,b.h},"Write a reply",.Detail,.Accent,.Center)
        ui.symbol(c,{x+reply.w-23,b.y,15,b.h},"pencil.line",.Accent,12)
        ui.target(c,reply,"Write a reply",Action.Trigger)
    }
}
