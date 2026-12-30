import { GameEngine } from "@papit/game-engine";

export class App {
    readonly engine = new GameEngine({ query: "canvas", theme: true });

    start() {
        // add the terrain, player and so on here: this.engine.add(...)
        this.engine.start();
    }
}
