package ui

// The drawing commands between this marker and its hit target form the control's layer.
Control_Appearance :: enum i32 {
    Primary, Secondary, Outline, Danger, Ghost, Danger_Soft, Tertiary,
    Pressable_Feedback, Switch, Choice,
}

begin_appearance :: proc(c:^Canvas, b:Box, style:Control_Appearance, radius:f32, disabled:bool,
                         interactive:bool = true, curve:Curve = .Squircle) -> int {
    i := c.count
    flags := i32(disabled) | (i32(interactive)<<1)
    push(c,{box=b,kind=.Control_Appearance,option=i32(style),radius=radius,curve=curve,selected=flags})
    return i
}

end_appearance :: proc(c:^Canvas, start:int) {
    if start < len(c.output) { c.output[start].value = i32(c.count-start-1) }
}
