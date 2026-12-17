package ui

CHAT_DOT :: 5
CHAT_DOTS_WIDTH :: 3*CHAT_DOT+2*SPACE

chat_dots :: proc(c:^Canvas,b:Box,description:cstring,animated:bool) {
    dots := center(b,CHAT_DOTS_WIDTH,CHAT_DOT)
    if animated {
        push(c,{box=dots,kind=.Shader,ink=.Muted,option=i32(Effect.Chat_Dots)})
    } else {
        for i in 0..<3 {
            fill(c,{dots.x+f32(i)*(CHAT_DOT+SPACE),dots.y,CHAT_DOT,CHAT_DOT},.Muted,CHAT_DOT/2)
        }
    }
    push(c,{box=b,kind=.Readout,text=description,role=.Status})
}

text_shimmer :: proc(c:^Canvas,b:Box,title:cstring,style:Style=.Body,ink:Ink=.Muted,animated:bool=true) {
    if !animated {
        label(c,b,title,style,ink)
        return
    }
    push(c,{box=b,kind=.Shader,ink=ink,option=i32(Effect.Text_Shimmer),value=i32(style),text=title})
}
