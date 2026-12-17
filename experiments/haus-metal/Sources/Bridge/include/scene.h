#include <stdint.h>

typedef struct {
    int32_t selected, chats, messages, paused;
    float sidebar, history;
} Workspace;

typedef struct {
    int32_t firstChat, firstMessage;
    float chatY, messageY;
} Layout;

typedef struct {
    float x, y, width, height;
    int32_t kind, role, index, clip;
    float phase;
} Paint;

void haus_scroll(Workspace *, float x, float delta);
void haus_replace(Workspace *, int32_t chats, int32_t messages);
void haus_click(Workspace *, float x, float y);
void haus_layout(const Workspace *, Layout *, float time, float *levels);
int32_t haus_scene(const Workspace *, const Layout *, const float *levels, Paint *, int32_t capacity);
