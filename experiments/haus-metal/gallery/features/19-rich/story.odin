package feature_19_rich
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"References","Quote","Checklist","Web link"}
icons := [?]cstring{"at","text.quote","checklist","link"}
content := [?]cstring{"**The beta is ready.** I ran `bun test` and checked *both* themes.\n\nI shared the review with", "Done. **All three windows** now agree.", "", "Read the [release notes](https://haus.chat) before trying the beta."}
refs := [?]cstring{"Blippy","product","HAU-128"}
marks := [?]cstring{"person","number","checklist"}
steps := [?]cstring{"Check light and dark mode","Review the shortcut menu","Send the beta invitation"}
destinations := [?]cstring{"Blippy","product","Fix the unread badge","haus.chat"}
kinds := [?]cstring{"Captain","Project","Issue · HAU-128","Website · local preview"}
symbols := [?]cstring{"person","number","checklist","globe"}
details := [?]cstring{"Assigned to Studio Mac.","3 members · 2 open Tasks","In progress · Tiny","Release notes · Keyboard shortcuts"}

story :: proc() -> catalog.Example {
    return {"Markdown & links","text.alignleft","Select formatted text, copy Markdown and open references in a local preview.",.Chat,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    p := catalog.inspector(c,r,s,names[:],"Content")
    catalog.hint(c,p,"⌘C","Copy selection")
    catalog.hint(c,p,"⌃↩","More options",1)
    b := ui.center(r.preview,min(f32(424),r.preview.w-56),238)
    ui.photo(c,{b.x,b.y,ui.AVATAR,ui.AVATAR},"blippy",ui.identity_radius(ui.AVATAR))
    ui.label(c,{b.x+42,b.y,b.w-42,30},"Blippy",.Label,.Accent_Text)
    ui.separator(c,b,46)
    if s.variant==1 {
        ui.fill(c,{b.x,b.y+68,3,56},.Muted)
        ui.readable(c,{b.x+16,b.y+70,b.w-22,55},"Keep every unread badge in sync with the last visible message.",A.Copy,0,.Muted)
        ui.menu_item(c,"Copy quote",A.Copy)
    } else if s.variant==2 {
        for text,i in steps {
            bit := i32(1)<<uint(i)
            ui.choice(c,{b.x,b.y+65+f32(i)*42,b.w,38},text,A.Flag,bit,catalog.flag(s,bit))
        }
        ui.progress(c,{b.x,b.y+218,b.w,6},"Checklist progress",
            (i32(catalog.flag(s,1))+i32(catalog.flag(s,2))+i32(catalog.flag(s,4)))*100/3)
        return
    }
    y := b.y+(s.variant==1 ? 146 : 68)
    ui.readable(c,{b.x,y,b.w,78},content[s.variant],A.Copy,i32(catalog.Copy.Markdown))
    ui.menu_item(c,"Copy Markdown",A.Copy,i32(catalog.Copy.Markdown))
    if s.variant==0 {
        for name,i in refs {
            chip := ui.columns({b.x,b.y+169,b.w,32},i,3,9)
            ui.chip(c,chip,name,.Accent,marks[i])
            ui.target(c,chip,name,A.Panel,i32(i)+1,.Link,radius=ui.RADIUS*2)
            ui.menu_item(c,"Open reference",A.Panel,i32(i)+1)
            ui.menu_item(c,"Copy name",A.Copy)
        }
    } else if s.variant==3 {
        link := ui.box(b.x,b.y+149,158,32)
        ui.symbol(c,{link.x,link.y,24,32},"arrow.up.right",.Accent_Text,13)
        ui.label(c,{link.x+27,link.y,link.w-27,32},"haus.chat",.Label,.Accent_Text)
        ui.target(c,link,"haus.chat",A.Panel,4,.Link)
        ui.menu_item(c,"Preview link",A.Panel,4)
        ui.menu_item(c,"Copy link",A.Copy,i32(catalog.Copy.Link))
    }
    if s.panel!=0 {
        d := catalog.dialog(c,r,"Reference preview",398,218)
        i := s.panel-1
        ui.item(c,{d.x,d.y,d.w,56},destinations[i],kinds[i],symbols[i],.Accent)
        ui.label(c,{d.x,d.y+72,d.w,28},details[i],.Detail)
        ui.button(c,A.Panel,{d.x+d.w-93,d.y+d.h-30,93,ui.BUTTON_MD},"Close",.Secondary)
    }
}
