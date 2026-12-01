# Cooklang code blocks for Buzz

A [Buzz](https://github.com/block/buzz-app) plugin that renders fenced code blocks tagged `cooklang` (or `cook`) in conversations as a recipe card: metadata, ingredients, cookware and a numbered method. It's a port of the [Obsidian cooklang codeblock plugin](https://github.com/raunaqgupta/obsidian-cooklang-codeblock-plugin).

![A cooklang recipe rendered as a recipe card in a Buzz thread](assets/plugin-in-use.png)

````
```cooklang
>> title: Pancakes
>> servings: 4
Crack @eggs{3} into a #blender, add @plain flour{125%g} and @milk{250%ml}.
Blend, then rest for ~{15%minutes}.
```
````

- `>> key: value` lines become metadata; `title` is shown as the card heading.
- Ingredients are merged by name and unit, summing numeric quantities.
- Cookware is listed once per item.
- Ingredients and cookware are highlighted in each step; timers show as chips.
- `--` line comments and `[- … -]` block comments are ignored.

## Typing a cooklang block in Buzz

The composer turns ``` into a code block as soon as you type the third backtick, before you can add a language. Press ⌘Z right after to keep the backticks as text, then type `cooklang`, or paste the whole block.

## Install

Settings → Plugins → Add → Git repository: `https://github.com/raunaqgupta/buzz-cooklang-codeblock-plugin`, branch `main`.

## Development

There's no build step: `plugin.js` is the plugin. Install the folder with **Browse** in Settings → Plugins → Add, edit, then reload the plugin.

## License

MIT. The Cooklang parser is ported from [@cooklang/cooklang-ts](https://github.com/cooklang/cooklang-ts) (MIT).
