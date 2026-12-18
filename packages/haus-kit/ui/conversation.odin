package ui

// Let TextKit handle character selection. The action supplies Copy and optional contextual items.
readable :: proc(c:^Canvas,b:Box,text:cstring,action:$A,value:i32,ink:Ink = .Text,key:i32 = 0) {
    push(c,{box=b,kind=.Target,ink=ink,option=i32(action),value=value,radius=5,text=text,role=.Message,control_key=key})
}

bubble :: proc(c:^Canvas,b:Box,text:cstring,action:$A,value:i32,mine:bool, contextual:bool = false,key:i32 = 0) {
    fill(c,b,mine ? .Accent : .Agent_Bubble,BUBBLE_RADIUS,.Round)
    control_frame(c,b,action,BUBBLE_RADIUS,.Round)
    readable(c,{b.x+BUBBLE_X,b.y+BUBBLE_Y,b.w-2*BUBBLE_X,b.h-2*BUBBLE_Y},text,action,value,mine ? .On_Accent : .Text,key)
    if !contextual { menu_item(c,"Copy message",action,value) }
}

attachment :: proc(c:^Canvas,b:Box,name,detail,icon:cstring,action:$A,index:i32) {
    fill(c,b,.Secondary,RADIUS*1.5)
    item(c,{b.x+12,b.y,b.w-24,b.h},name,detail,icon,.Accent,28)
    symbol(c,{b.x+b.w-37,b.y,28,b.h},"arrow.up.left.and.arrow.down.right",.Muted,13)
    target(c,b,name,action,index,radius=RADIUS*1.5)
}

reaction :: proc(c:^Canvas,b:Box,name,emoji:cstring,action:$A,value:i32,selected:bool,position:i32,key:i32 = 0) {
    push(c,{box=b,kind=.Sticker,text=emoji,value=position})
    target(c,b,name,action,value,.Check,selected,radius=0,key=key)
}

divider :: proc(c:^Canvas,b:Box,title:cstring) {
    separator(c,{b.x,b.y,b.w/2-38,1},b.h/2)
    chip(c,center(b,60,21),title)
    separator(c,{b.x+b.w/2+38,b.y,b.w/2-38,1},b.h/2)
}
