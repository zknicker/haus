package ui

// Emit after the visible tiles. Only edges with more content receive a fade.
scroll_shadow :: proc(c:^Canvas, bounds:Box, name:cstring, first,last:int, size:f32, ink:Ink) {
    edges := i32(first>0) | (i32(first<last)<<1)
    push(c,{box=bounds,kind=.Scroll_Shadow,ink=ink,option=i32(last),value=i32(first),
        radius=size,text=name,selected=edges})
}
