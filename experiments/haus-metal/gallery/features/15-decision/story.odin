package feature_15_decision
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Choose one","Custom answer","Answered","Withdrawn","Closed"}
icons := [?]cstring{"circle.inset.filled","text.cursor","checkmark.circle","arrow.uturn.backward","lock"}

story :: proc() -> catalog.Example {
    return {"Decisions","checkmark.bubble","Answer once, write an alternative or inspect a resolved Decision.",.Chat,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    _ = catalog.inspector(c,r,s,names[:],"Decision")
    catalog.decision(c,r.preview,s,catalog.Decision(s.variant))
}
