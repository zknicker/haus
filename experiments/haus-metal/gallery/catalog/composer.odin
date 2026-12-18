package catalog
import "kit:ui"

models := [?]cstring{"GPT-5.6 Sol","GPT-5.6 Terra","Opus"}
projects := [?]cstring{"planning","product","all"}
devices := [?]cstring{"Studio Mac","MacBook Pro","Cloud","Development Mac"}

// Match the comparison Computer's connected ChatGPT and disconnected Claude accounts.
model_options :: proc(c:^ui.Canvas, selected:i32) {
    ui.menu_header(c,"ChatGPT")
    ui.menu_item(c,models[0],Action.Model,0,selected==0)
    ui.menu_item(c,models[1],Action.Model,1,selected==1)
    ui.menu_header(c,"Claude")
    ui.menu_item(c,models[2],Action.Model,2,enabled=false)
}

history :: proc(c:^ui.Canvas,r:Regions,s:State,embedded:bool = false,compact:bool = false) {
    if s.sent<(compact ? 1 : 2) || s.panel!=0 && s.panel!=7 { return }
    p := ui.inset(r.inspector,20)
    button := ui.box(p.x,p.y+p.h-32,p.w,32)
    if embedded { button = {r.preview.x+16,r.preview.y+10,148,32} }
    ui.button(c,Action.Panel,button,"Sent messages",.Secondary,value=7)
    if s.panel==7 {
        d := dialog(c,r,"Sent messages",518,392)
        ui.label(c,{d.x,d.y,d.w-46,32},"Sent messages",.Subtitle)
        ui.icon_button(c,{d.x+d.w-32,d.y,32,32},"Close messages","xmark",Action.Panel)
        ui.readable(c,{d.x,d.y+52,d.w,d.h-54},"Sent messages",Action.Copy,i32(Copy.History))
        ui.menu_item(c,"Copy messages",Action.Copy,i32(Copy.History))
    }
}

// TextKit measures at the final line width. A longer message can open in a scrollable preview.
receipt :: proc(c:^ui.Canvas,r:Regions,b:ui.Box,s:State) {
    height := clamp(f32(s.receipt_height)+2*ui.BUBBLE_Y,39,b.h-(s.has_context!=0 ? 26 : 0))
    area := ui.box(b.x,b.y+b.h-height,b.w,height)
    if s.has_context!=0 {
        ui.value(c,{b.x,area.y-25,b.w,23},"sent context",0,.Caption,.Muted)
    }
    ui.bubble(c,area,"Sent message",Action.Copy,i32(Copy.Sent),true)
    if f32(s.receipt_height) > height-2*ui.BUBBLE_Y {
        ui.menu_item(c,"Show full message",Action.Panel,6)
        ui.icon_button(c,{b.x-38,area.y,34,34},"Show full message","arrow.up.left.and.arrow.down.right",Action.Panel,6)
    }
    if s.panel==6 {
        d := dialog(c,r,"Full message",544,400)
        ui.label(c,{d.x,d.y,d.w-42,32},"Sent message",.Subtitle)
        ui.icon_button(c,{d.x+d.w-32,d.y,32,32},"Close message","xmark",Action.Panel)
        ui.readable(c,{d.x,d.y+53,d.w,d.h-53},"Sent message",Action.Copy,i32(Copy.Sent))
        ui.menu_item(c,"Copy message",Action.Copy,i32(Copy.Sent))
    }
}

composer_height :: proc(s:State) -> f32 {
    return ui.message_height(f32(s.editor_height),s.attached!=0 ? ui.PROMPT_FILES : 0)+(s.reply!=0 ? ui.PROMPT_REPLY : 0)
}

composer :: proc(c:^ui.Canvas,area:ui.Box,s:State,failed:bool = false,stop:bool = false,placeholder:cstring = "Message", offline:bool = false) {
    b := area
    if s.reply != 0 { b.y += ui.PROMPT_REPLY; b.h -= ui.PROMPT_REPLY }
    ready := !offline && (s.typed > 0 || s.attached != 0)
    stopping := stop && !ready
    state:ui.Prompt_State = stopping ? .Stop : !ready ? .Empty : failed ? .Failed : .Ready
    ui.message_prompt(c,b,placeholder,Action.Edit,stopping ? Action.Flag : Action.Submit,Action.Attach,
                      i32(Input.Message),state,value=stopping ? 8 : 0,attachment_height=s.attached!=0 ? ui.PROMPT_FILES : 0,
                      replying=s.reply!=0)
    if s.reply != 0 { ui.message_reply(c,{area.x,area.y,area.w,ui.PROMPT_REPLY},Action.Reply) }
    if s.attached != 0 {
        row := ui.box(b.x+ui.PROMPT_PAD,b.y+ui.PROMPT_PAD,min(f32(ui.SPACE*64),b.w-2*ui.PROMPT_PAD),ui.PROMPT_FILE_SIDE)
        start := c.count
        ui.push(c,{box=row,kind=.Composer_Files})
        ui.stroke(c,row,.Line,ui.RADIUS*1.5)
        ui.symbol(c,{row.x+12,row.y,32,row.h},"doc.text",.Muted,22)
        ui.value(c,{row.x+53,row.y,row.w-96,row.h},"attachment",0,.Detail)
        ui.icon_button(c,{row.x+row.w-36,row.y+15,30,30},"Remove attachment","xmark",Action.Attach)
        if start < len(c.output) { c.output[start].value = i32(c.count-start) }
    }
}
