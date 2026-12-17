package catalog
import "core:testing"

@(test)
responsive :: proc(t:^testing.T) {
    for width in 1080..=1600 {
        r := regions(f32(width),800)
        testing.expect(t,r.preview.x+r.preview.w+20 == r.inspector.x)
        testing.expect(t,r.variants.x+r.variants.w == r.inspector.x+r.inspector.w)
        testing.expect(t,r.preview.y+r.preview.h+56 == r.variants.y)
    }
}
