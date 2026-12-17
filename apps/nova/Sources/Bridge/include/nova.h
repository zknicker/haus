#pragma once
#include <stdint.h>
typedef struct {
    int32_t selected, channels, first, connection;
    int32_t messages, read_failed, composer;
} Workspace;

int32_t nova_scene(Workspace *, float width, float height, void *commands, int32_t capacity);
