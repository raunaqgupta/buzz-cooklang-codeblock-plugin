// Cooklang recipes for Buzz.
// Renders ```cooklang / ```cook code blocks as a recipe card: metadata,
// ingredients, cookware and method. Port of
// https://github.com/raunaqgupta/obsidian-cooklang-codeblock-plugin, with the
// parser ported from @cooklang/cooklang-ts 1.2.7 (MIT).

export const inject = ["react", "conversation"];

// ---------- Parser (cooklang-ts grammar) ----------

const METADATA = /^>>\s*(?<key>.+?):\s*(?<value>.+)/;
const M_INGREDIENT = /@(?<mIngredientName>[^@#~[]+?)\{(?<mIngredientQuantity>[^]*?)(?:%(?<mIngredientUnits>[^}]+?))?\}/;
const S_INGREDIENT = /@(?<sIngredientName>[^\s\t\p{Zs}\p{P}]+)/;
const M_COOKWARE = /#(?<mCookwareName>[^@#~[]+?)\{(?<mCookwareQuantity>.*?)\}/;
const S_COOKWARE = /#(?<sCookwareName>[^\s\t\p{Zs}\p{P}]+)/;
const TIMER = /~(?<timerName>.*?)(?:\{(?<timerQuantity>.*?)(?:%(?<timerUnits>.+?))?\})/;
const COMMENT = /--.*/g;
const BLOCK_COMMENT = /\s*\[-[\s\S]*?-\]\s*/g;
const SHOPPING_LIST = /\n\s*\[(?<name>.+)\]\n(?<items>[^]*?)(?:\n\n|$)/g;
const TOKENS = new RegExp(
  [METADATA, M_INGREDIENT, S_INGREDIENT, M_COOKWARE, S_COOKWARE, TIMER].map((r) => r.source).join("|"),
  "gu",
);

const DEFAULT_INGREDIENT_AMOUNT = "some";
const DEFAULT_COOKWARE_AMOUNT = 1;

function parseQuantity(quantity) {
  if (!quantity || quantity.trim() === "") return undefined;
  quantity = quantity.trim();
  const [left, right] = quantity.split("/");
  const numLeft = Number(left);
  const numRight = Number(right);
  if (right && isNaN(numRight)) return quantity;
  if (!isNaN(numLeft) && !numRight) return numLeft;
  if (!isNaN(numLeft) && !isNaN(numRight) && !(left.startsWith("0") || right.startsWith("0")))
    return numLeft / numRight;
  return quantity;
}

function parseUnits(units) {
  if (!units || units.trim() === "") return undefined;
  return units.trim();
}

export function parseCooklang(source) {
  const ingredients = [];
  const cookwares = [];
  const metadata = {};
  const steps = [];

  source = source.replace(COMMENT, "").replace(BLOCK_COMMENT, " ");
  // Shopping-list sections aren't part of the recipe card.
  source = source.replace(SHOPPING_LIST, "\n");

  const lines = source.split(/\r?\n/).filter((l) => l.trim().length > 0);
  stepLoop: for (const line of lines) {
    const step = [];
    let pos = 0;
    for (const match of line.matchAll(TOKENS)) {
      const g = match.groups;
      if (!g) continue;
      if (g.key && g.value) {
        metadata[g.key.trim()] = g.value.trim();
        continue stepLoop;
      }
      const index = match.index || 0;
      if (pos < index) step.push({ type: "text", value: line.substring(pos, index) });
      let token;
      if (g.sIngredientName) {
        token = { type: "ingredient", name: g.sIngredientName, quantity: DEFAULT_INGREDIENT_AMOUNT, units: "" };
        ingredients.push(token);
      } else if (g.mIngredientName) {
        token = {
          type: "ingredient",
          name: g.mIngredientName,
          quantity: parseQuantity(g.mIngredientQuantity) ?? DEFAULT_INGREDIENT_AMOUNT,
          units: parseUnits(g.mIngredientUnits) ?? "",
        };
        ingredients.push(token);
      } else if (g.sCookwareName) {
        token = { type: "cookware", name: g.sCookwareName, quantity: DEFAULT_COOKWARE_AMOUNT };
        cookwares.push(token);
      } else if (g.mCookwareName) {
        token = {
          type: "cookware",
          name: g.mCookwareName,
          quantity: parseQuantity(g.mCookwareQuantity) ?? DEFAULT_COOKWARE_AMOUNT,
        };
        cookwares.push(token);
      } else if (g.timerQuantity !== undefined) {
        token = {
          type: "timer",
          name: g.timerName,
          quantity: parseQuantity(g.timerQuantity) ?? 0,
          units: parseUnits(g.timerUnits) ?? "",
        };
      }
      if (token) step.push(token);
      pos = index + match[0].length;
    }
    if (pos < line.length) step.push({ type: "text", value: line.substring(pos) });
    if (step.length > 0) steps.push(step);
  }
  return { ingredients, cookwares, metadata, steps };
}

// ---------- Formatting (same rules as the Obsidian plugin) ----------

function formatNumber(n) {
  if (Number.isInteger(n)) return n.toString();
  return n.toFixed(2).replace(/\.?0+$/, "");
}

export function formatQuantity(quantity, units) {
  if (quantity === undefined || quantity === "" || quantity === 0) return units ? units : "";
  const q = typeof quantity === "number" ? formatNumber(quantity) : quantity;
  return units ? `${q} ${units}` : q;
}

export function mergeIngredients(ingredients) {
  const byKey = new Map();
  const order = [];
  for (const ing of ingredients) {
    const key = `${ing.name.toLowerCase()}|${ing.units}`;
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, { ...ing });
      order.push(key);
    } else if (typeof existing.quantity === "number" && typeof ing.quantity === "number") {
      existing.quantity += ing.quantity;
    } else if (existing.quantity === "" || existing.quantity === undefined) {
      existing.quantity = ing.quantity;
    }
  }
  return order.map((k) => byKey.get(k));
}

function uniqueCookware(cookwares) {
  const seen = new Set();
  return cookwares.filter((cw) => {
    const key = cw.name.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// ---------- Styles (Buzz core tokens) ----------

const S = {
  card: {
    border: "1px solid var(--border-standard)",
    borderRadius: 8,
    padding: "var(--space-panel-inset, 16px)",
    color: "var(--text-primary)",
    background: "var(--surface-message)",
    lineHeight: 1.5,
    minWidth: 0,
  },
  title: { margin: "0 0 var(--space-2, 8px) 0", fontSize: "1.25em", fontWeight: 600 },
  metaList: {
    margin: 0,
    display: "grid",
    gridTemplateColumns: "max-content 1fr",
    gap: "4px 12px",
  },
  metaKey: { fontWeight: 600, color: "var(--text-secondary)", textTransform: "capitalize" },
  metaValue: { margin: 0 },
  hr: { border: "none", borderTop: "1px solid var(--border-standard)", margin: "12px 0" },
  heading: { margin: "16px 0 8px 0", fontSize: "1.05em", fontWeight: 600 },
  firstHeading: { margin: "0 0 8px 0", fontSize: "1.05em", fontWeight: 600 },
  list: { margin: 0, paddingInlineStart: "1.5em" },
  item: { margin: "4px 0" },
  step: { margin: "8px 0", paddingInlineStart: 4 },
  quantity: { fontWeight: 600 },
  ingredient: { fontWeight: 600, color: "var(--text-categorical-green)" },
  cookware: { fontWeight: 600, color: "var(--text-categorical-blue)" },
  timer: {
    display: "inline-block",
    background: "var(--surface-inset)",
    padding: "0 6px",
    borderRadius: 4,
    fontFamily: "var(--font-mono, ui-monospace, monospace)",
    fontSize: "0.9em",
  },
  error: {
    border: "1px solid var(--border-danger)",
    borderRadius: 8,
    padding: "12px 16px",
    color: "var(--text-primary)",
  },
  errorMessage: { fontWeight: 600, color: "var(--text-danger)", marginBottom: 8 },
  errorSource: {
    margin: 0,
    padding: "8px 12px",
    background: "var(--surface-inset)",
    borderRadius: 4,
    fontSize: "0.85em",
    whiteSpace: "pre-wrap",
    color: "var(--text-secondary)",
  },
};

// ---------- Plugin ----------

export function apply(ctx) {
  const React = ctx.react;
  const h = React.createElement;

  function Token({ token }) {
    switch (token.type) {
      case "ingredient": {
        const qty = formatQuantity(token.quantity, token.units);
        return h("span", { style: S.ingredient, title: qty || undefined }, token.name);
      }
      case "cookware":
        return h("span", { style: S.cookware }, token.name);
      case "timer": {
        const label = formatQuantity(token.quantity, token.units) || token.name || "timer";
        return h("span", { style: S.timer, title: token.name || undefined }, label);
      }
      default:
        return token.value;
    }
  }

  function QuantityItem({ quantity, name }) {
    return h(
      "li",
      { style: S.item },
      quantity ? h(React.Fragment, null, h("span", { style: S.quantity }, quantity), " ") : null,
      h("span", null, name),
    );
  }

  function CooklangRecipe({ code }) {
    const parsed = React.useMemo(() => {
      try {
        return { recipe: parseCooklang(code) };
      } catch (err) {
        return { error: err instanceof Error ? err.message : String(err) };
      }
    }, [code]);

    if (parsed.error) {
      return h(
        "div",
        { style: S.error, role: "alert" },
        h("div", { style: S.errorMessage }, `⚠ Cooklang parse error: ${parsed.error}`),
        h("pre", { style: S.errorSource }, code),
      );
    }

    const { metadata, ingredients, cookwares, steps } = parsed.recipe;
    const keys = Object.keys(metadata);
    const titleKey = keys.find((k) => k.toLowerCase() === "title");
    const otherKeys = keys.filter((k) => k !== titleKey);
    const children = [];
    let first = keys.length === 0;
    const heading = (text) => {
      const style = first ? S.firstHeading : S.heading;
      first = false;
      return h("h4", { style }, text);
    };

    if (keys.length > 0) {
      children.push(
        h(
          "div",
          { key: "meta" },
          titleKey ? h("h3", { style: S.title }, metadata[titleKey]) : null,
          otherKeys.length > 0
            ? h(
                "dl",
                { style: S.metaList },
                otherKeys.flatMap((k) => [
                  h("dt", { key: `k-${k}`, style: S.metaKey }, k),
                  h("dd", { key: `v-${k}`, style: S.metaValue }, metadata[k]),
                ]),
              )
            : null,
        ),
        h("hr", { key: "hr", style: S.hr }),
      );
    }

    if (ingredients.length > 0) {
      children.push(
        h(
          "section",
          { key: "ingredients" },
          heading("Ingredients"),
          h(
            "ul",
            { style: S.list },
            mergeIngredients(ingredients).map((ing, i) =>
              h(QuantityItem, { key: i, quantity: formatQuantity(ing.quantity, ing.units), name: ing.name }),
            ),
          ),
        ),
      );
    }

    if (cookwares.length > 0) {
      children.push(
        h(
          "section",
          { key: "cookware" },
          heading("Cookware"),
          h(
            "ul",
            { style: S.list },
            uniqueCookware(cookwares).map((cw, i) =>
              h(QuantityItem, { key: i, quantity: formatQuantity(cw.quantity, ""), name: cw.name }),
            ),
          ),
        ),
      );
    }

    if (steps.length > 0) {
      children.push(
        h(
          "section",
          { key: "steps" },
          heading("Method"),
          h(
            "ol",
            { style: S.list },
            steps.map((step, i) =>
              h("li", { key: i, style: S.step }, step.map((token, j) => h(Token, { key: j, token }))),
            ),
          ),
        ),
      );
    }

    return h("div", { style: S.card, className: "cooklang-recipe" }, children);
  }

  ctx.conversation.registerCodeBlock({
    id: "cooklang",
    title: "Cooklang recipe",
    matches: (language) => {
      const l = language.toLowerCase();
      return l === "cooklang" || l === "cook";
    },
    component: CooklangRecipe,
  });
}
