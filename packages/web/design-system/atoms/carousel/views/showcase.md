Slides you can swipe, click or step through with the keyboard. The controls are separate parts, so you decide where they go.

```html
<pap-carousel aria-label="Highlights" loop>
    <pap-carousel-gallery><article style="display:grid;place-items:center;height:11rem;border-radius:1rem;font-size:1.5rem;font-weight:600;background:#efa527;color:#4d1a15">Swipe me</article><article style="display:grid;place-items:center;height:11rem;border-radius:1rem;font-size:1.5rem;font-weight:600;background:#4d1a15;color:#fff">Or use the arrows</article><article style="display:grid;place-items:center;height:11rem;border-radius:1rem;font-size:1.5rem;font-weight:600;background:#2f5d50;color:#fff">Or the dots</article></pap-carousel-gallery>
    <div style="display:flex;align-items:center;justify-content:space-between;margin-top:1rem"><pap-carousel-prev></pap-carousel-prev><pap-carousel-dots></pap-carousel-dots><pap-carousel-next></pap-carousel-next></div>
</pap-carousel>
```

## Plays by itself, politely
Autoplay pauses while someone hovers or has focus inside, and stays off for people who asked for less motion.
```html
<pap-carousel aria-label="Autoplay" autoplay loop duration="3000">
    <pap-carousel-gallery><article style="display:grid;place-items:center;height:11rem;border-radius:1rem;font-size:1.5rem;font-weight:600;background:#efa527;color:#4d1a15">Swipe me</article><article style="display:grid;place-items:center;height:11rem;border-radius:1rem;font-size:1.5rem;font-weight:600;background:#4d1a15;color:#fff">Or use the arrows</article><article style="display:grid;place-items:center;height:11rem;border-radius:1rem;font-size:1.5rem;font-weight:600;background:#2f5d50;color:#fff">Or the dots</article></pap-carousel-gallery>
    <div style="display:flex;justify-content:center;margin-top:1rem"><pap-carousel-dots></pap-carousel-dots></div>
</pap-carousel>
```
