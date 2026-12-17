package shell
import "core:testing"
import "gallery:catalog"

@(test)
navigation_resets_local_controls :: proc(t:^testing.T) {
    s := catalog.State{}
    gallery_event(&s,.Theme,0)
    gallery_event(&s,.Pause,0)
    gallery_event(&s,.Palette,3)
    gallery_event(&s,.Amount,500)
    testing.expect(t,s.amount == 100)
    gallery_event(&s,.Amount,-1)
    testing.expect(t,s.amount == 0)
    gallery_event(&s,.Open,2)
    testing.expect(t,s.page == 2 && s.light == 1 && s.paused == 1)
    testing.expect(t,s.amount == 68 && s.palette == 0 && s.speed == 1)
}

@(test)
changing_variant_clears_receipt :: proc(t:^testing.T) {
    s := catalog.State{}
    gallery_event(&s,.Trigger,0)
    testing.expect(t,s.trigger == 1)
    gallery_event(&s,.Choose,1)
    testing.expect(t,s.variant == 1 && s.trigger == 0)
}
