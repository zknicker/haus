package ui

// Modal input scope without a scrim. Flip toward the side with space before clamping.
popover :: proc(c:^Canvas, area,anchor:Box, name:cstring, w,h:f32, trailing:bool = true) -> Box {
    gap :: 7
    left := trailing ? anchor.x+anchor.w-w : anchor.x
    below, above := anchor.y+anchor.h+gap,anchor.y-gap-h
    limit := area.y+area.h-gap
    y := below+h<=limit || below+h-limit <= area.y+gap-above ? below : above
    frame := box(clamp(left,area.x+gap,area.x+area.w-w-gap),clamp(y,area.y+gap,limit-h),w,h)
    modal(c,{},name)
    card(c,frame,RADIUS*1.5)
    return frame
}
