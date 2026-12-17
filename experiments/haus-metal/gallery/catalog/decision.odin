package catalog
import "kit:ui"

Decision :: enum { Open, Writing, Answered, Withdrawn, Closed }

decision :: proc(c:^ui.Canvas,b:ui.Box,s:State,status:Decision,inbox:bool = false) {
    ui.card(c,b)
    d := ui.inset(b,21)
    ui.photo(c,{d.x,d.y,28,28},"blippy",9)
    ui.label(c,{d.x+38,d.y,d.w-40,28},"Blippy · #product",.Detail,.Muted)
    ui.label(c,{d.x,d.y+49,d.w,26},"When should we send the invite?",.Subtitle)
    ui.label(c,{d.x,d.y+82,d.w,21},"The beta is ready for the first 25 people.",.Detail,.Muted)
    if s.notice!=0 || s.sent!=0 || status==.Answered {
        ui.chip(c,{d.x,d.y+134,112,26},"Answered",.Success)
        if s.sent!=0 { ui.value(c,{d.x,d.y+174,d.w,34},"submitted",0) }
        else { ui.label(c,{d.x,d.y+174,d.w,34},s.notice==2 ? "Monday morning" : "Friday afternoon") }
        return
    }
    if status==.Closed || status==.Withdrawn {
        ui.label(c,{d.x,d.y+146,d.w,26},status==.Closed ? "Closed · the chat was archived" : "Blippy withdrew this Decision.",.Detail,.Muted)
        return
    }
    if (status==.Writing) != (s.trigger!=0) {
        ui.prompt(c,{d.x,d.y+123,d.w,78},"Write your answer",Action.Edit,Action.Submit,i32(Input.Answer),s.typed>0 ? .Ready : .Empty,large=true)
        ui.button(c,Action.Trigger,{d.x,d.y+213,128,30},"See choices",.Ghost)
        return
    }
    options := [?]cstring{"Friday afternoon","Monday morning"}
    for name,i in options {
        row := ui.box(d.x,d.y+124+f32(i)*44,d.w,36)
        ui.fill(c,row,i==0 ? .Raised : .Secondary,ui.BUTTON_RADIUS)
        if inbox { ui.key(c,{row.x+7,row.y+6,24,24},i==0 ? "1" : "2") }
        x:f32 = inbox ? 40 : 12
        ui.label(c,{row.x+x,row.y,row.w-x-144,36},name,.Label)
        if i==0 { ui.label(c,{row.x+row.w-139,row.y,124,36},"Recommended",.Caption,.Muted,.Right) }
        ui.target(c,row,name,inbox ? Action.Answer : Action.Notice,i32(i)+1)
    }
    ui.button(c,Action.Trigger,{d.x,d.y+216,154,30},inbox ? "Something else" : "Write a reply",.Ghost)
}
