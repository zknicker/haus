package comparison
import "base:runtime"
import "../gallery/catalog"

@(export)
custom_layout :: proc "c" (w,h:f32, out: ^catalog.Regions) {
    context = runtime.default_context()
    out^ = catalog.regions(w,h)
}
