package feature_65_activity
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Typing","Working","Complete","Failed","Waiting","Idle"}
icons := [?]cstring{"ellipsis","bolt","checkmark","exclamationmark.triangle","pause","circle"}
tones := [?]ui.Tone{.Accent,.Accent,.Success,.Danger,.Warning,.Neutral}
turn_actions := [?]cstring{"Begin reply","Complete run","Replay turn","Retry turn","Continue turn","Start turn"}
next_phase := [?]i32{1,2,0,0,1,0}
work := [?]cstring{"","Running bun test…","Worked for 42s · read 1 file, ran 1 command",
    "Failed after 8s · read 1 file, ran 1 command"}

story :: proc() -> catalog.Example {
    return {"Activity marks","waveform.path.ecg",
        "Follow the typing indicator and run steps as a Captain starts and finishes a reply.",.Feedback,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    p := ui.inset(r.inspector,20)
    ui.label(c,{p.x,p.y,p.w,24},"Turn replay",.Label)
    ui.button(c,A.Choose,{p.x,p.y+36,p.w,ui.BUTTON_MD},turn_actions[s.variant],.Secondary,value=next_phase[s.variant])
    ui.switcher(c,A.Toggle,{p.x,p.y+78,p.w,34},"Animate activity",s.toggle != 0)

    b := ui.center(r.preview,min(f32(520),r.preview.w-24),330)
    ui.card(c,b,ui.RADIUS*2)
    content := ui.inset(b,22)
    ui.label(c,{content.x,content.y,content.w-110,24},"Verify the Inbox shortcuts",.Heading)
    ui.chip(c,{content.x+content.w-96,content.y,96,24},names[s.variant],tones[s.variant],icons[s.variant])
    ui.separator(c,content,37)

    ui.photo(c,{content.x,content.y+53,28,28},"owner",ui.identity_radius(28))
    ui.label(c,{content.x+40,content.y+51,content.w-40,20},"You",.Label)
    ui.label(c,{content.x+40,content.y+73,content.w-40,22},"Can you run the Inbox shortcut tests?")
    ui.separator(c,content,113)

    animated := s.toggle != 0 && s.paused == 0 && s.reduce_motion == 0
    reply := ui.box(content.x,content.y+130,content.w,content.h-130)
    if s.variant == 0 {
        ui.photo(c,{reply.x+40,reply.y+2,16,16},"blippy",ui.identity_radius(16))
        ui.chat_dots(c,{reply.x+62,reply.y,ui.CHAT_DOTS_WIDTH,20},"Blippy is typing",animated)
        return
    }

    ui.photo(c,{reply.x,reply.y,28,28},"blippy",ui.identity_radius(28))
    ui.label(c,{reply.x+40,reply.y-2,reply.w-40,22},"Blippy",.Label)
    result := [?]cstring{"","I’ll run the focused Inbox suite.","The Inbox shortcut suite passes. All 8 tests are green.",
        "One shortcut test failed.","Which shortcut should I use?","Ready to run the Inbox shortcut suite."}
    ui.label(c,{reply.x+40,reply.y+21,reply.w-40,24},result[s.variant])
    if s.variant < len(work) {
        run_steps(c,{reply.x+40,reply.y+49,reply.w-40,ui.ACTIVITY_HEIGHT},s,animated)
    }
}

run_steps :: proc(c:^ui.Canvas,b:ui.Box,s:catalog.State,animated:bool) {
    open := catalog.flag(s,1)
    title := work[s.variant]
    title_w := min(b.w-26,c.measure(title,14*c.text_scale)+2)
    line := ui.box(b.x,b.y,title_w,b.h)
    ui.text_shimmer(c,line,title,animated=animated && s.variant==1)
    hit := ui.box(b.x-6,b.y,title_w+28,b.h)
    ui.symbol(c,{b.x+title_w+6,b.y,14,b.h},open ? "chevron.up" : "chevron.down",.Muted,9)
    ui.target(c,hit,title,A.Flag,1,.Disclosure,open,radius=ui.RADIUS)
    step_y := b.y+b.h+3
    ui.disclosure_body(c,{hit.x,step_y,b.w,54},A.Flag,1,0)
    if !open { return }
    row := ui.box(b.x,step_y,b.w,25)
    step(c,row,"doc.text","Read shortcut-groups.ts",.Muted)
    row.y += 26
    marks := [?]cstring{"","terminal","checkmark","exclamationmark.triangle"}
    lines := [?]cstring{"","Running bun test","Ran bun test · 8 passed","Ran bun test · 1 failed"}
    step(c,row,marks[s.variant],lines[s.variant],s.variant==3 ? .Danger_Text : .Muted)
}

step :: proc(c:^ui.Canvas,b:ui.Box,icon,title:cstring,ink:ui.Ink) {
    ui.symbol(c,{b.x,b.y,16,b.h},icon,ink,13)
    ui.label(c,{b.x+25,b.y,b.w-25,b.h},title,.Detail,ink)
}
