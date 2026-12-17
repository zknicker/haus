package ui

// Let TextKit handle character selection. The action supplies Copy and optional contextual items.
readable :: proc(c:^Canvas,b:Box,text:cstring,action:$A,value:i32,ink:Ink = .Text) {
    push(c,{b,.Target,ink,i32(action),value,5,text,.Message,0})
}

bubble :: proc(c:^Canvas,b:Box,text:cstring,action:$A,value:i32,mine:bool) {
    fill(c,b,mine ? .Accent : .Raised,BUBBLE_RADIUS)
    readable(c,{b.x+BUBBLE_X,b.y+BUBBLE_Y,b.w-2*BUBBLE_X,b.h-2*BUBBLE_Y},text,action,value,mine ? .On_Accent : .Text)
    menu_item(c,"Copy message",action,value)
}

attachment :: proc(c:^Canvas,b:Box,name,detail,icon:cstring,action:$A,index:i32) {
    fill(c,b,.Secondary,14)
    item(c,{b.x+12,b.y,b.w-24,b.h},name,detail,icon,.Accent,28)
    symbol(c,{b.x+b.w-37,b.y,28,b.h},"arrow.up.left.and.arrow.down.right",.Muted,13)
    target(c,b,name,action,index,radius=14)
}

reaction :: proc(c:^Canvas,b:Box,name,emoji:cstring,action:$A,value:i32,selected:bool,count:cstring = nil) {
    fill(c,b,selected ? .Soft : .Raised,b.h/2)
    mark := b
    if count != nil {
        mark.w -= 16
        label(c,{mark.x+mark.w-2,b.y,16,b.h},count,.Badge,selected ? .Accent_Text : .Text)
    }
    label(c,mark,emoji,count == nil ? .Heading : .Body,.Text,.Center)
    target(c,b,name,action,value,count == nil ? .Grid_Cell : .Check,selected,radius=b.h/2)
}

divider :: proc(c:^Canvas,b:Box,title:cstring) {
    separator(c,{b.x,b.y,b.w/2-38,1},b.h/2)
    chip(c,center(b,60,21),title)
    separator(c,{b.x+b.w/2+38,b.y,b.w/2-38,1},b.h/2)
}
