static float4 chatDots(Vertex v, float time) {
    float dot = v.size.y;
    float spacing = (v.size.x - dot) * .5;
    float x = v.uv.x * v.size.x - dot * .5;
    float index = clamp(round(x / spacing), 0., 2.);
    float phase = fract((time + (2. - index) * .12) / 1.2);
    float emphasis = smoothstep(0., .4, phase) * (1. - smoothstep(.4, .8, phase));
    float radius = dot * .5 * mix(.85, 1., emphasis);
    float distance = length(float2(x - index * spacing, (v.uv.y - .5) * dot));
    float edge = max(fwidth(distance), .001) * .5;
    float alpha = (1. - smoothstep(radius - edge, radius + edge, distance)) * mix(.35, 1., emphasis);
    return v.color * alpha;
}

static float4 textShimmer(Vertex v, float time, texture2d<float> mask, float4 bounds) {
    constexpr sampler glyph(filter::linear, address::clamp_to_zero);
    float glyphAlpha = mask.sample(glyph, (v.position.xy - bounds.xy) / bounds.zw).a;
    float center = mix(-.5, 1.5, fract(time / 2.5));
    float highlight = saturate(1. - abs(v.uv.x - center) * v.size.x / 26.);
    float rest = v.params.y > 0. ? .8 : .45;
    float alpha = glyphAlpha * mix(rest, 1., highlight);
    return v.color * alpha;
}
