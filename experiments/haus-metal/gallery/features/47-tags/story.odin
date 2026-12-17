package feature_47_tags
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Tags","Filters","Segments","Chips"}
icons := [?]cstring{"tag","line.3.horizontal.decrease","rectangle.split.3x1","checkmark.circle"}
chips := [?]cstring{"Design","Bug","Docs","Small"}
repositories := [?]ui.Tag{
    {title="haus/mac",remove_label="Remove tag, haus/mac"},
    {title="haus/web",remove_label="Remove tag, haus/web"},
    {title="haus/kit",remove_label="Remove tag, haus/kit"},
}
filters := [?]ui.Tag{
    {"Project is Haus","Remove tag, Project is Haus","Project is","Haus"},
    {"Status is Todo","Remove tag, Status is Todo","Status is","Todo"},
    {"Priority is High","Remove tag, Priority is High","Priority is","High"},
}
options := [?]cstring{"Open","In progress","Done"}
marks := [?]cstring{"circle","clock","checkmark.circle"}
subtitles := [?]cstring{"Review the icon set","Rework the sidebar","Ship the new menu"}

story :: proc() -> catalog.Example {
    return {"Tags & filters","tag","Add and remove filters independently, then clear the group.",.Controls,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    if s.variant == 3 {
        p := catalog.inspector(c,r,s,names[:],"Selection")
        catalog.hint(c,p,"Space","Toggle")
        b := ui.center(r.preview,398,100)
        for name,i in chips {
            bit := i32(1)<<uint(i)
            on := catalog.flag(s,bit)
            a := ui.columns({b.x,b.y,b.w,34},i,len(chips),10)
            ui.chip(c,a,name,on ? .Accent : .Neutral,on ? "checkmark" : "plus")
            ui.target(c,a,name,A.Flag,bit,.Check,on)
        }
        if s.flags != 0 {
            ui.button(c,A.Flag,{b.x,b.y+56,114,ui.BUTTON_MD},"Clear all",.Outline,value=s.flags)
        }
        return
    }
    if s.variant == 2 {
        p := catalog.inspector(c,r,s,names[:],"Selection")
        catalog.hint(c,p,"← →","Select")
        b := ui.center(r.preview,398,142)
        ui.segments(c,A.Select,{b.x,b.y,b.w,34},options[:],s.selection)
        ui.item(c,{b.x,b.y+66,b.w,62},options[s.selection],subtitles[s.selection],marks[s.selection],.Accent)
        return
    }
    p := catalog.inspector(c,r,s,names[:],"Selection","Enabled")
    catalog.hint(c,p,"← →","Focus tag")
    catalog.hint(c,p,"⌫","Remove",1)
    issues := s.variant == 1
    b := ui.center(r.preview,424,issues ? 252 : 76)
    choices := issues ? filters[:] : repositories[:]
    enabled := s.toggle != 0
    // Flags track removals so each example starts with its full set of tags.
    active := ((i32(1)<<uint(len(choices)))-1) &~ s.flags
    ui.button(c,A.Menu,{b.x,b.y,issues ? 84 : 188,ui.BUTTON_SM},
        issues ? "Filter" : "Choose repositories",.Secondary,disabled=!enabled,value=i32(A.Flag))
    if enabled {
        for item,i in choices {
            bit := i32(1)<<uint(i)
            ui.menu_item(c,item.title,A.Flag,bit,active & bit != 0)
        }
    }
    if active != 0 {
        ui.button(c,A.Flag,{b.x+b.w-116,b.y,116,ui.BUTTON_SM},
            issues ? "Clear filters" : "Clear all",.Ghost,disabled=!enabled,value=active)
    }
    row := ui.box(b.x,b.y+40,b.w,24)
    for item,i in choices {
        bit := i32(1)<<uint(i)
        if active & bit != 0 { ui.tag(c,&row,item,A.None,A.Flag,bit,enabled) }
    }
    if !issues { return }
    y := b.y+(active == 0 ? 40 : 80)
    matches := [?]i32{0b111,0b101,0b000}
    details := [?]cstring{"Haus · Todo · High","Haus · In progress · High","Docs · Done · Normal"}
    for title,i in subtitles {
        if matches[i] & active != active { continue }
        ui.item(c,{b.x,y,b.w,50},title,details[i],marks[i],.Accent)
        y += 56
    }
}
