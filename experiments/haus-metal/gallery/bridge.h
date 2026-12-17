#include <stdint.h>
typedef struct { float x,y,w,h; } RectF;
typedef struct {
    RectF box;
    int32_t kind, ink, option, value;
    float radius;
    const char *text;
} Command;
typedef struct {
    int32_t page, light, paused, variant, palette, amount, toggle, trigger, size, speed;
} GalleryState;
void gallery_event(GalleryState *, int32_t action, int32_t value);
int32_t gallery_scene(const GalleryState *, float width, float height, Command *, int32_t capacity);
