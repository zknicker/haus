package ui

// Modal input scope without a scrim. Flip toward the side with space before clamping.
popover :: proc(c:^Canvas, area,anchor:Box, name:cstring, w,h:f32, trailing:bool = true, radius:f32 = RADIUS*1.5,
                gap:f32 = 7, padding:f32 = 7) -> Box {
    left := trailing ? anchor.x+anchor.w-w : anchor.x
    below, above := anchor.y+anchor.h+gap,anchor.y-gap-h
    limit := area.y+area.h-padding
    more_below := area.y+area.h-anchor.y-anchor.h >= anchor.y-area.y
    y := below+h<=limit || more_below ? below : above
    frame := box(clamp(left,area.x+padding,area.x+area.w-w-padding),clamp(y,area.y+padding,limit-h),w,h)
    modal(c,{},name)
    card(c,frame,radius)
    return frame
}
