package ui

TAB_EDGE :: (TAB_HEIGHT-TAB_MARK)/2

tab :: proc(c:^Canvas, bounds:Box, title,icon:cstring, select,close:$A,index:i32,
            active,closable:bool, focused:bool = true, source:cstring = nil, close_name:cstring = "Close",
            portrait:cstring = nil) {
    if active && focused { card(c,bounds,TAB_RADIUS) }
    else if active { fill(c,bounds,.Raised,TAB_RADIUS) }
    b := bounds
    if closable {
        b.w -= TAB_CLOSE+TAB_EDGE*2
        x := box(b.x+b.w+TAB_EDGE,b.y+TAB_EDGE,TAB_CLOSE,TAB_CLOSE)
        group := active ? -1 : reveal(c,bounds)
        symbol(c,x,"xmark",.Text,TAB_GLYPH-2)
        if !active { end_reveal(c,group) }
        target(c,x,close_name,close,index,radius=RADIUS)
    }
    left:f32 = TAB_GUTTER
    marked := portrait != nil || icon != nil
    if marked { left += TAB_EDGE+TAB_MARK }
    compact := b.w < 64 || (source == nil && c.measure != nil &&
        c.measure(title,13*c.text_scale) > b.w-left-TAB_EDGE)
    if marked || compact {
        mark := compact ? center(b,TAB_MARK,TAB_MARK) : box(b.x+TAB_EDGE,b.y+TAB_EDGE,TAB_MARK,TAB_MARK)
        if portrait != nil { photo(c,mark,portrait,TAB_MARK*0.3) }
        else { symbol(c,mark,icon != nil ? icon : "bubble.left",active ? .Text : .Muted,13) }
    }
    if !compact {
        text := box(b.x+left,b.y,b.w-left-TAB_EDGE,b.h)
        if source != nil { value(c,text,source,index,.Detail,active ? .Text : .Muted) }
        else { label(c,text,title,.Detail,active ? .Text : .Muted) }
    }
    if closable { control_frame(c,bounds,select,TAB_RADIUS) }
    target(c,b,title,select,index,.Tab,active,radius=TAB_RADIUS)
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
