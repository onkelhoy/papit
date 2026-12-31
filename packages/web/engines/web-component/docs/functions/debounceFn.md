# debounceFn and throttleFn

Wrap a function so it runs less often. For methods there are [`@debounce` and `@throttle`](../decorators/debounce.md).

```ts
debounceFn(execute, delay = 300)
throttleFn(execute, delay = 300)
```

```ts
import { debounceFn, throttleFn } from "@papit/web-component";

const save = debounceFn((text: string) => console.log("saving", text), 300);
save("a");
save("ab"); // only this one, 300 ms later

const track = throttleFn((x: number) => console.log(x), 100);
window.addEventListener("pointermove", event => track(event.clientX));
```

- `debounceFn` waits until there were no calls for `delay` ms.
- `throttleFn` runs the first call at once, and the latest of the others when the delay is over.
- `this` and the arguments are passed on. The result isn't, and there is no cancel.
- The default delay is exported as `STANDARD_DELAY`.
