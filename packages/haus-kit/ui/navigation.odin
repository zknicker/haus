package ui

// A tab and its close affordance never claim the same input rectangle.
tab :: proc(c:^Canvas, bounds:Box, title,icon:cstring, select,close:$A,index:i32,
            active,closable:bool, focused:bool = true, source:cstring = nil, close_name:cstring = "Close") {
    if active { fill(c,bounds,focused ? .Segment : .Surface,12) }
    b := bounds
    if closable {
        b.w -= 30
        x := box(b.x+b.w,b.y,30,b.h)
        symbol(c,x,"xmark",.Muted,10)
        target(c,x,close_name,close,index)
    }
    left:f32 = 12
    if icon != nil || b.w < 64 {
        mark := b.w < 64 ? b : box(b.x+8,b.y,19,b.h)
        symbol(c,mark,icon != nil ? icon : "bubble.left",active ? .Text : .Muted,13)
        left = 32
    }
    if b.w >= 64 {
        text := box(b.x+left,b.y,b.w-left-4,b.h)
        if source != nil { value(c,text,source,index,.Label,active ? .Text : .Muted) }
        else { label(c,text,title,.Label,active ? .Text : .Muted) }
    }
    target(c,b,title,select,index,.Tab,active)
}

// Absolute position keeps the leading pane stable when the window resizes.
split :: proc(c:^Canvas,b:Box,x,minimum:f32,action:$A) -> f32 {
    limit := min(minimum,(b.w-1)/2)
    edge := clamp(x>0 ? x : b.x+b.w/2,b.x+limit,b.x+b.w-limit-1)
    fill(c,{edge,b.y,1,b.h},.Line)
    target(c,{edge-5,b.y,11,b.h},"Resize panes",action,i32(edge),.Splitter,radius=3)
    return edge
}

mark_row :: proc(c:^Canvas,b:Box,selected:bool,lifted:bool) {
    if selected || lifted { fill(c,b,.Raised,10) }
    if lifted { stroke(c,b,.Focus,10) }
}

trail :: proc(c:^Canvas,b:Box,items:[]cstring,action:$A,depth:i32) {
    active := i32(len(items))-1-depth
    for name,i in items {
        if i32(i) > active { break }
        slot := columns(b,i,len(items),22)
        label(c,slot,name,.Label,i32(i) == active ? .Text : .Muted)
        if i32(i) < active {
            symbol(c,{slot.x+slot.w,slot.y,20,slot.h},"chevron.right",.Muted,10)
            target(c,slot,name,action,i32(len(items)-1-i),.Link)
        }
    }
}
