# @debounce and @throttle

Both limit how often a method runs. `@debounce` waits until the calls stop. `@throttle` runs at once, then at most once per delay, and ends with the latest call.

```ts
import { debounce, throttle } from "@papit/web-component";

class Search {
    @debounce(300)
    find(text: string) {
        console.log("search", text); // once, after typing stops
    }

    @throttle(100)
    follow(x: number) {
        console.log("at", x); // while moving, 10 times a second
    }
}
```

| Form | Effect |
| --- | --- |
| `@debounce` | 300 ms, the exported `STANDARD_DELAY` |
| `@debounce(500)` | Another delay |
| `@debounce("findLater")` | Adds `findLater()`, `find()` itself stays immediate |
| `@debounce({ delay: 500, name: "findLater" })` | Both |

`@throttle` takes the same forms. An added method isn't known to TypeScript, so declare it: `declare findLater: Search["find"];`.

Each instance has its own timer. The method returns nothing, and a waiting call can't be cancelled: check `this.isConnected` if it may run after the element is gone. Without a class, use [`debounceFn` or `throttleFn`](../functions/debounceFn.md).
