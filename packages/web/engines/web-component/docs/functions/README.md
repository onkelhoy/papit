# Functions

Utility functions that can be used independently from decorators or components.

## Available Functions

- [debounceFn and throttleFn](./debounceFn.md) — Make a function run less often.
- [FormatNumber](./FormatNumber.md) — Formats numbers into compact, human-readable strings using locale rules.
- [ExtractSlotValue](./ExtractSlotValue.md) — Recursively extracts non-empty text content from a `<slot>` element.
- [lerp & lerpValue](./lerp.md) — Linearly interpolate values or remap a value from one range to another.
- [generateUUID](./generateUUID.md) — Generates a random RFC4122 version 4 UUID.
- [CumulativeOffset](./CumulativeOffset.md) — Calculates the cumulative top/left offset of an element relative to the document.
- [nextParent](./NextParent.md) — Finds the closest parent element or shadow host of a given element.
- [findTarget](./findTarget.md) — Finds the element a selector names, or the nearest qualifying ancestor (through shadow hosts).

`resolve(value)` awaits a value, a promise or a function that returns either.
