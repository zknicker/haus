package ui

// Small removable tags. A filter can mute its prefix while retaining one spoken title.
Tag :: struct {
    title, remove_label: cstring,
    prefix, value: cstring,
}

tag :: proc(c:^Canvas, row:^Box, item:Tag, focus,remove:$A, key:i32, enabled:bool = true) {
    points := 12*c.text_scale
    text := item.prefix == nil ? item.title : item.value
    prefix := item.prefix == nil ? f32(0) : c.measure(item.prefix,points)+2+SPACE
    width := c.measure(text,points)+2
    w := 2*SPACE+prefix+width+SPACE+12+2*SPACE
    b := center({row.x,row.y,w,row.h},w,4*SPACE*c.text_scale+SPACE)
    // HeroUI expands the 12-point remove glyph to a 24-point hit target.
    close := box(b.x+b.w-2*SPACE-18,b.y+b.h/2-12,24,24)
    radius :: RADIUS*1.5
    start := begin_appearance(c,b,.Secondary,radius,!enabled)
    fill(c,b,.Raised,radius)
    x := b.x+2*SPACE
    if item.prefix != nil { label(c,{x,b.y,prefix-SPACE,b.h},item.prefix,.Caption,.Muted) }
    label(c,{x+prefix,b.y,width,b.h},text,.Caption)
    symbol(c,close,"xmark",.Text,12)
    end_appearance(c,start)
    target(c,b,item.title,focus,key,.Grid_Cell,enabled=enabled,radius=radius)
    if enabled { menu_item(c,item.remove_label,remove,key) }
    target(c,close,item.remove_label,remove,key,enabled=enabled)
    row.x += w+SPACE
}
