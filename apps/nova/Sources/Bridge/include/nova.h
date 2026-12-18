#pragma once
#include <stdint.h>
typedef struct {
    int32_t kind, unread, folded;
} SidebarRow;
typedef struct {
    int32_t selected, rows, first, lifted, reveal, connection;
    int32_t tabs, active, back, forward;
    int32_t messages, read_failed, composer, task;
    int32_t read_only, replying, attachments, recovery, chat_notice;
    int32_t recovery_failed, restore_disabled;
    float editor_height, recovery_width;
    int32_t pages, page, web_focused, page_loading, page_failed;
    float divider, minimum_width;
    int32_t is_home, enabled, sending, notice, models_available, branch, projects_available, machines_available;
    float picker_widths[6];
    int32_t hidden, rail, route, section_rows, section_first, section_failed;
    int32_t swapped;
} Workspace;

typedef struct { float x, y, w, h; } MessageRect;
int32_t nova_message_actions(int32_t mode, MessageRect viewport, MessageRect anchor, uint64_t selected,
                             int32_t link, int32_t writable, void *commands, int32_t capacity);
const char *nova_reaction(int32_t index);
int32_t nova_scene(Workspace *, const SidebarRow *rows, const int32_t *marks, float width, float height, void *commands, int32_t capacity);
