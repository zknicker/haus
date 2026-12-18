package ui

CODE_FIELD_LENGTH :: 8
CODE_FIELD_GAP :: SPACE*2
CODE_FIELD_WIDTH :: CODE_FIELD_LENGTH*(SPACE*9.5 + CODE_FIELD_GAP)+6

// The slots are visual. One native editor owns the text, selection and the accessibility value.
code_field :: proc(c: ^Canvas, b: Box, name: cstring, action: $A, value: i32,
                   disabled: bool = false) {
    gap: f32 = CODE_FIELD_GAP
    separator: f32 = 2*gap+6
    radius :: RADIUS*1.5
    width := (b.w - 6*gap - separator)/CODE_FIELD_LENGTH
    for i in 0..<CODE_FIELD_LENGTH {
        x := b.x+f32(i)*(width+gap)
        if i >= 4 { x += separator-gap }
        slot := box(x,b.y,width,b.h)
        fill(c,slot,disabled ? .Raised : .Surface,radius)
        stroke(c,inset(slot,0.5),.Outline,radius)
    }
    fill(c,center(b,6,2),.Line,1)
    target(c,b,name,action,value,.Field,enabled=!disabled,radius=radius)
}

// An unavailable field retains its native value and accessible name without adding a hit.
form_field :: proc(c: ^Canvas, b: Box, name: cstring, action: $A, value: i32,
                   role: Role = .Field, invalid: bool = false, disabled: bool = false,
                   trailing: f32 = 0) {
    if !disabled {
        field(c,b,name,action,value,role,invalid,trailing=trailing)
        return
    }
    radius := role == .Editor ? f32(RADIUS*3) : b.h/2
    curve:Curve = role == .Editor ? .Squircle : .Round
    fill(c,b,.Raised,radius,curve)
    stroke(c,b,invalid ? .Danger : .Outline,radius,curve)
    leading:f32 = 14
    if role == .Search {
        symbol(c,{b.x+12,b.y,18,b.h},"magnifyingglass",.Muted,14)
        leading = 38
    }
    target(c,box(b.x+leading,b.y+7,b.w-leading-14-trailing,b.h-14),name,action,value,role,enabled=false)
}
