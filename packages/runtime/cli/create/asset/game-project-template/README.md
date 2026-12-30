# VARIABLE_TITLE

VARIABLE_DESCRIPTION

## Structure

```
packages/
  app/                  the game itself, puts the rest together
  media/                shared images, models and textures
  audio/
    sound/
  game/
    terrain/
    props/
    effects/
    character/
      rig/
      character/
      player/
  network/
    session/            only for what @papit/game-network doesn't do
  ui/
    atoms/              menu-button
    molecules/          menu-panel
    menus/              main-menu, pause-menu, settings-menu
```

Every package starts as an empty stub. Add one with `npm run create`.

## Commands

| Command | Does |
| --- | --- |
| `npm start` | Runs the game, build first |
| `npm run build` | Builds every package |
| `npm test` | Tests every package |
| `npm run site` | The game on `/` and every package on `/showcase/`, into `packages/app/dist` |

A push to `main` puts the site on GitHub Pages, once Settings → Pages → Source is "GitHub Actions".

## License

VARIABLE_PROJECTLICENSE
