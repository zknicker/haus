package catalog
import "kit:ui"

Regions :: struct {
    rail, bar, preview, inspector, variants: ui.Box,
}

regions :: proc(w, h: f32) -> Regions {
    rail: f32 = 208
    inset: f32 = 32
    content := w - rail - 2*inset
    stage := content - 276
    height := h - 410
    return {
        {0, 0, rail, h},
        {rail, 0, w-rail, 60},
        {rail+inset, 160, stage, height},
        {rail+inset+stage+20, 160, 256, height},
        {rail+inset, h-194, content, 162},
    }
}
