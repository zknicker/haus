package ui

TAB_EDGE :: (TAB_HEIGHT-TAB_MARK)/2

desktop_card :: proc(c:^Canvas,b:Box) {
    card(c,inset(b,0.5),SHELL_RADIUS-0.5,.Workspace,.Round)
}

// Haus opts these two actions into round geometry at the same chrome height.
sidebar_header :: proc(c:^Canvas, area:Box, search,create:$A, search_value:i32 = 0) {
    plus := sidebar_search(c,area,search,search_value)
    sidebar_new(c,plus,create)
}

sidebar_search :: proc(c:^Canvas, area:Box, search:$A, search_value:i32 = 0) -> Box {
    pad :: COMPACT_SPACE*3
    gap :: SPACE*2
    h :: CHROME_FIELD
    y := area.y+(area.h-h)/2
    pill := box(area.x+pad,y,area.w-2*pad-h-gap,h)
    plus := box(pill.x+pill.w+gap,y,h,h)
    start := begin_appearance(c,pill,.Tertiary,h/2,false,curve=.Round)
    fill(c,pill,.Raised,h/2,.Round)
    symbol(c,{pill.x+SPACE*1.75,y,16,h},"Search01Icon",.Muted,16)
    label(c,{pill.x+SPACE*7.5,y,pill.w-74,h},"Search",.Detail,.Muted)
    label(c,{pill.x+pill.w-42,y,31,h},"⌘K",.Detail,.Muted,.Right)
    end_appearance(c,start)
    target(c,pill,"Search",search,search_value,radius=h/2,curve=.Round)
    return plus
}

sidebar_new :: proc(c:^Canvas, plus:Box, create:$A) {
    icon_button(c,plus,"New","Add01Icon",create,ink=.Muted,role=.Popup,style=.Tertiary,round=true)
}

tab :: proc(c:^Canvas, bounds:Box, title,icon:cstring, select,close:$A,index:i32,
            active,closable:bool, focused:bool = true, source:cstring = nil, close_name:cstring = "Close",
            portrait:cstring = nil) {
    if active { card(c,bounds,TAB_RADIUS,.Active_Tab) }
    ink:Ink = active ? (focused ? .Text : .Muted) : .Inactive_Tab
    b := bounds
    if closable {
        b.w -= TAB_CLOSE+TAB_EDGE*2
        x := box(b.x+b.w+TAB_EDGE,b.y+TAB_EDGE,TAB_CLOSE,TAB_CLOSE)
        group := active ? -1 : reveal(c,bounds)
        symbol(c,x,"Cancel01Icon",.Text,TAB_GLYPH)
        if !active { end_reveal(c,group) }
        target(c,x,close_name,close,index,radius=TAB_RADIUS)
    }
    left:f32 = TAB_GUTTER
    marked := portrait != nil || icon != nil
    if marked { left += TAB_EDGE+TAB_MARK }
    compact := b.w < 64 || (source == nil && c.measure != nil &&
        c.measure(title,13*c.text_scale) > b.w-left-TAB_EDGE)
    if marked || compact {
        mark := compact ? center(b,TAB_MARK,TAB_MARK) : box(b.x+TAB_EDGE,b.y+TAB_EDGE,TAB_MARK,TAB_MARK)
        if portrait != nil { photo(c,mark,portrait,identity_radius(TAB_MARK),index) }
        else { symbol(c,mark,icon != nil ? icon : "bubble.left",ink,source != nil ? 16 : 13) }
    }
    if !compact {
        text := box(b.x+left,b.y,b.w-left-TAB_EDGE,b.h)
        if source != nil { value(c,text,source,index,.Detail,ink) }
        else { label(c,text,title,.Detail,ink) }
    }
    if closable { control_frame(c,bounds,select,TAB_RADIUS) }
    target(c,b,title,select,index,.Tab,active,radius=TAB_RADIUS)
}

// Absolute position keeps the leading pane stable when the window resizes.
split :: proc(c:^Canvas,b:Box,x,minimum:f32,action:$A) -> f32 {
    limit := min(minimum,(b.w-1)/2)
    edge := clamp(x>0 ? x : b.x+b.w/2,b.x+limit,b.x+b.w-limit-1)
    fill(c,{edge,b.y,1,b.h},.Line)
    // The host reads the range and the adjacent hit target together.
    push(c,{box={b.x+limit,b.y,max(0,b.w-2*limit-1),b.h},kind=.Split_Range})
    target(c,{edge-5,b.y,11,b.h},"Resize panes",action,i32(edge),.Splitter,radius=3)
    return edge
}

mark_row :: proc(c:^Canvas,b:Box,selected:bool,lifted:bool) {
    radius := identity_radius(24)+3
    if selected || lifted { fill(c,b,.Raised,radius) }
    if lifted { stroke(c,b,.Focus,radius) }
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
