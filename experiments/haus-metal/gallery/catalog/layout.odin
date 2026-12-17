package catalog
import "kit:ui"

Regions :: struct {
    rail, bar, preview, inspector, variants: ui.Box,
}

window :: proc(r:Regions) -> ui.Box { return {0,0,r.bar.x+r.bar.w,r.rail.h} }

regions :: proc(w, h: f32) -> Regions {
    rail: f32 = 208
    inset: f32 = 32
    content := w - rail - 2*inset
    stage := content - 276
    compact := h < 800
    top:f32 = compact ? 98 : 136
    variants:f32 = compact ? 106 : 134
    gap:f32 = compact ? 18 : 56
    height := h - top - gap - variants - 24
    return {
        {0, 0, rail, h},
        {rail, 0, w-rail, 50},
        {rail+inset, top, stage, height},
        {rail+inset+stage+20, top, 256, height},
        {rail+inset, h-variants-24, content, variants},
    }
}
