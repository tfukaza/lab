# Registry review

**189 canonical ingredients** (down from 265 regex-derived) · **308 raw strings mapped** · 0 dangling.

Adjudicate each `_review` block in `src/lib/data/ingredients.proposed.json` and **delete it**. Validation rejects any file still containing a `_review` key, so unreviewed entries cannot ship.

> **Record every correction in `scripts/lib/vocabulary-overrides.mjs`.** The model is a good proposer and an unreliable decider — it re-merged `red pepper` into `bell pepper` even with an explicit prompt rule. Overrides are applied deterministically after the LLM pass, so your decisions survive regenerating the vocabulary.

| Tier | Reason | Rows | Decision |
|---|---|---|---|
| A | `AMBIGUOUS_MAPPING` | 45 | confirm or correct the raw→canonical call |
| B | `MODEL_UNSURE` | 15 | confirm the definition |
| C | `MISSING_EACH_OUNCES` | 22 | ounces per unit, or switch to `oz` |
| D | `UNUSED` | 4 | keep for the pantry dropdown, or delete |
| E | `NEEDS_PACKAGE` | 189 | fill `packages[]` — coarse is fine, dd-cli replaces these in phase 2 |

> Tier E is where this stalls if you let it. Put in a plausible size/price and move on.


## Tier C — count items missing ounces-per-unit

| Ingredient | Category |
|---|---|
| `asparagus` | produce |
| `bay leaf` | pantry |
| `black olive` | pantry |
| `bok choy` | produce |
| `bread` | pantry |
| `butternut squash` | produce |
| `cabbage` | produce |
| `carrot` | produce |
| `grape tomato` | produce |
| `green bean` | produce |
| `jalapeno` | produce |
| `lettuce` | produce |
| `orange` | produce |
| `papaya` | produce |
| `pea` | produce |
| `potato` | produce |
| `pumpkin` | produce |
| `rutabaga` | produce |
| `snow pea` | produce |
| `turnip` | produce |
| `yellow pepper` | produce |
| `zucchini` | produce |

## Tier A — ambiguous mappings

| Canonical | Raw strings that landed here |
|---|---|
| `apricot` | "Dried Apricots" |
| `beef` | "Corned Beef", "Oxtail", "Sirloin steak", "sirloin steak strips" |
| `black olive` | "Green Olives" |
| `black pepper` | "Pepper" |
| `bread` | "Baguette", "Crusty Bread", "Breadcrumbs" |
| `brown rice` | "Rice" |
| `cannellini bean` | "Cannellini Beans", "cannellini beans, drained" |
| `caraway` | "Caraway Seed" |
| `cavatappi` | "cavatappi pasta" |
| `cheese` | "Bryndza cheese" |
| `chicken` | "Chicken Wings" |
| `chicken breast` | "Chicken" |
| `chicken broth` | "Chicken Stock Cube" |
| `chicken sausage` | "Italian chicken sausage" |
| `chili bean paste` | "Chilli Bean Paste" |
| `chili powder` | "chilli powder" |
| `cider` | "Cider" |
| `cooking oil` | "Oil" |
| `daikon` | "Daikon Radish" |
| `egg` | "Egg White" |
| `fish` | "Fish fillet", "Pilchards", "white fish" |
| `five spice` | "Chinese five spice powder" |
| `flour` | "Flour", "Plain Flour" |
| `heavy cream` | "Clotted Cream", "Double Cream" |
| `jalapeno` | "Red Chilli", "Green Chilli" |
| `lamb` | "Lamb Kidney", "Lamb Leg", "Lamb Shoulder" |
| `lettuce` | "little gem lettuce" |
| `mushroom` | "Mushrooms", "Shiitake Mushrooms" |
| `mustard` | "Dijon mustard" |
| `parsley` | "dried parsley flakes" |
| `pastry` | "Shortcrust Pastry" |
| `pea` | "Broad Beans" |
| `peanut` | "Peanuts" |
| `potato` | "Floury Potatoes", "New Potatoes" |
| `red pepper flake` | "Chilli Flakes" |
| `rice` | "Jasmine Rice" |
| `sesame sauce` | "Chinese Sesame Sauce" |
| `sherry` | "Dry sherry" |
| `sugar` | "Caster Sugar", "Granulated sugar", "Sugar", "Brown Sugar", "Golden Caster Sugar" |
| `tofu` | "extra-firm tofu" |
| `turkey` | "ground turkey" |
| `vegetable` | "Raw Vegetables", "stir-fry vegetables" |
| `vinegar` | "vinegar" |
| `white wine` | "Dry White Wine" |
| `yogurt` | "Greek Yogurt", "plain Greek yogurt" |

## Highest-usage ingredients — worth extra care

| Ingredient | Unit | Raw forms | Category | Shelf |
|---|---|---|---|---|
| `beef` | oz | 8 | meat | 3d |
| `cooking oil` | oz | 8 | pantry | 365d |
| `fish` | oz | 7 | meat | 3d |
| `bread` | count | 6 | pantry | 7d |
| `chicken breast` | oz | 6 | meat | 3d |
| `potato` | count | 5 | produce | 14d |
| `shrimp` | oz | 5 | meat | 2d |
| `sugar` | oz | 5 | pantry | 365d |
| `cilantro` | oz | 4 | produce | 7d |
| `ginger` | oz | 4 | produce | 14d |
| `green onion` | count (0.5 oz) | 4 | produce | 14d |
| `lamb` | oz | 4 | meat | 3d |
| `parmesan` | oz | 4 | dairy | 60d |
| `parsley` | oz | 4 | produce | 7d |
| `pork` | oz | 4 | meat | 3d |
| `brown rice` | oz | 3 | pantry | 365d |
| `carrot` | count | 3 | produce | 14d |
| `chicken broth` | oz | 3 | pantry | 365d |
| `cornstarch` | oz | 3 | pantry | 365d |
| `cumin` | oz | 3 | pantry | 365d |
