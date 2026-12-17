package catalog
import "kit:ui"

Action :: enum i32 { None, Open, Theme, Pause, Reset, Variant, Palette, Amount, Toggle, Trigger, Size, Speed, Choose }

State :: struct {
    page, light, paused, variant, palette, amount, toggle, trigger, size, speed: i32,
}

Example :: struct {
    title, icon, summary: cstring,
    group: Group,
    draw: proc(c: ^ui.Canvas, r: Regions, s: State),
}
Group :: enum { Agents, Controls, Foundations }
