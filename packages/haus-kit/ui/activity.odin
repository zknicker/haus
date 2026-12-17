package ui

ACTIVITY_HEIGHT :: SPACE*8
ACTIVITY_DETAIL_HEIGHT :: 24

activity :: proc(c:^Canvas, b:Box, title:cstring, action:$A, value:i32, open:bool, body_height:f32) {
    w := min(b.w,c.measure(title,14*c.text_scale)+32)
    hit := box(b.x-8,b.y,w,ACTIVITY_HEIGHT)
    label(c,{b.x,b.y,w-24,hit.h},title,.Body,.Muted)
    symbol(c,{hit.x+w-22,b.y,16,hit.h},open ? "chevron.up" : "chevron.down",.Muted,10)
    target(c,hit,title,action,value,.Disclosure,open,radius=RADIUS*1.25)
    disclosure_body(c,{hit.x,b.y+hit.h,b.w+8,body_height},action,value)
}

activity_step :: proc(c:^Canvas, b:Box, title,icon,metadata,elapsed:cstring,
                      action:$A, value:i32, expanded:bool, detail:cstring, following:f32, has_next:bool) {
    mark := box(b.x+SPACE/2,b.y+SPACE,SPACE*6,SPACE*6)
    if has_next {
        mark_end := mark.y+mark.h
        next_mark := b.y+b.h+SPACE+(expanded ? ACTIVITY_DETAIL_HEIGHT : 0)
        fill(c,{mark.x+mark.w/2-0.5,mark_end,1,next_mark-mark_end},.Outline)
    }
    fill(c,mark,.Secondary,mark.w/2,.Round)
    symbol(c,mark,icon,.Muted,15)
    content_x := mark.x+mark.w+SPACE*3
    x := content_x
    width := c.measure(title,14*c.text_scale)
    label(c,{x,b.y,width,b.h},title)
    x += width+SPACE*2
    end := b.x+b.w-22
    if metadata != nil {
        w := c.measure(metadata,14*c.text_scale)
        if x+w+48 < end {
            label(c,{x,b.y,w,b.h},metadata,.Body,.Muted)
            x += w+SPACE*2
        }
    }
    if x+42 <= end { label(c,{x,b.y,end-x,b.h},elapsed,.Body,.Muted) }
    symbol(c,{end,b.y,16,b.h},expanded ? "chevron.up" : "chevron.down",.Muted,10)
    target(c,b,title,action,value,.Disclosure,expanded,radius=RADIUS*0.75)
    line := box(content_x,b.y+b.h,b.x+b.w-content_x,ACTIVITY_DETAIL_HEIGHT)
    disclosure_body(c,{b.x,line.y,b.w,line.h},action,value,following)
    if expanded { label(c,line,detail,.Mono,.Muted) }
}
