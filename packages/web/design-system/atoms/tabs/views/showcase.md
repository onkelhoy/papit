Several views in the space of one. Arrow keys move between them and the panels come along.

```html
<pap-tabs aria-label="Account"><pap-tab value="profile">Profile</pap-tab><pap-tab value="billing">Billing</pap-tab><pap-tab value="team">Team</pap-tab><pap-tabpanel value="profile"><p>Your name and picture.</p></pap-tabpanel><pap-tabpanel value="billing"><p>Cards and receipts.</p></pap-tabpanel><pap-tabpanel value="team"><p>Who can see what.</p></pap-tabpanel></pap-tabs>
```

With `mode="scroll"` every panel shows and the tabs follow along as you scroll.

```html
<div style="height: 14rem; overflow: auto"><pap-tabs mode="scroll" aria-label="Guide"><pap-tab value="plan">Plan</pap-tab><pap-tab value="build">Build</pap-tab><pap-tab value="ship">Ship</pap-tab><pap-tabpanel value="plan" style="min-height: 12rem"><p>Write down what it should do.</p></pap-tabpanel><pap-tabpanel value="build" style="min-height: 12rem"><p>Make the smallest thing that works.</p></pap-tabpanel><pap-tabpanel value="ship" style="min-height: 12rem"><p>Let people use it.</p></pap-tabpanel></pap-tabs></div>
```
