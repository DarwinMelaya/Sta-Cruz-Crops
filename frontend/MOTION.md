Signature moment: the Filters & data sheet slides up from the bottom edge over the map on phones.

| Moves | Trigger | What moves | Duration | Easing | Explains | Reduced motion |
| --- | --- | --- | --- | --- | --- | --- |
| Landing hero | Load | opacity, translate 16px to 0 | 600ms | ease-out | Origin: page arrives once | 100ms fade |
| Landing sections, stat/tool/class cards | Scroll into view, once | opacity, translate 16px to 0, 40ms stagger | 600ms | ease-out | State: new content entering | 100ms fade |
| Coverage bars | Scroll into view, once | scaleX 0 to 1 | 600ms (marketing reveal) | ease-out | State: value being drawn | Same, no scale |
| FAQ answer | Click | height 0 to auto, opacity | 240ms in, 180ms out | move | Origin: grows from its question | Fade only |
| Mobile nav menu | Tap | opacity, translate -4px | 180ms in, 100ms out | ease-out | Origin: hangs from header | Fade only |
| Buttons | Press | scale 0.97 | 80ms | ease-out | Feedback: tap heard | None |
| Cards | Press (touch) | scale 0.98 | CSS 150ms | default | Feedback: tap heard | Same |
| Dashboard sheet (phone) | Open / close | translateY 100% to 0 | 280ms in, 180ms out | ease-out | Origin: its own bottom edge | Fade only |
| Filters & data button | Mount | opacity, translate 16px | 240ms | ease-out | Origin: arrives from bottom | Fade only |
| Charts (donut, bars, histogram) | Mount | stroke-dasharray, scaleX, scaleY | 300ms | ease-out | State: data being drawn | Donut instant; others fade |

Kept still on purpose: filter inputs, parcel list, sort, map pan/zoom, swipe handle, NDVI timeline (frequent or data being read).
