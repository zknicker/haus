#pragma once
#include <stdint.h>
typedef struct {
    int32_t selected, channels, first, connection;
    int32_t tabs, active, back, forward;
    int32_t messages, read_failed, composer;
    int32_t pages, page, web_focused, page_loading, page_failed;
    float divider, minimum_width;
} Workspace;

int32_t nova_scene(Workspace *, const int32_t *unread, float width, float height, void *commands, int32_t capacity);
