package comparison
import "base:runtime"
import "../gallery/kit/ui"

@(export)
custom_layout :: proc "c" (w,h:f32, out: ^ui.Regions) {
    context = runtime.default_context()
    out^ = ui.regions(w,h)
}
