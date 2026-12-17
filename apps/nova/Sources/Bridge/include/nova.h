#pragma once
#include <stdint.h>
typedef struct {
    int32_t kind, unread, folded;
} SidebarRow;
typedef struct {
    int32_t selected, rows, first, lifted, reveal, connection;
    int32_t tabs, active, back, forward;
    int32_t messages, read_failed, composer, task;
    int32_t pages, page, web_focused, page_loading, page_failed;
    float divider, minimum_width;
    int32_t is_home, enabled, sending, notice, effort, branch;
    float picker_widths[6];
    int32_t hidden, rail, route, section_rows, section_first, section_failed;
} Workspace;

int32_t nova_scene(Workspace *, const SidebarRow *rows, float width, float height, void *commands, int32_t capacity);
