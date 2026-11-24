import { expect, test, type Page } from "@playwright/test";

const DIVORCE = "Comment divorcer à l'amiable ?";

async function search(page: Page, query: string) {
  await page.getByLabel("Votre question").fill(query);
  await page.getByRole("button", { name: "Rechercher" }).click();
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("a query shows up to 5 cards with the expected fields", async ({
  page,
}) => {
  await search(page, DIVORCE);

  const cards = page.getByRole("listitem");
  await expect(cards).toHaveCount(5);
  const first = cards.first();
  const link = first.getByRole("link");
  await expect(link).toHaveAttribute("href", /^https:\/\/www\.service-public/);
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(first).toContainText("Fiche pratique");
  await expect(first).toContainText("Particuliers");
  await expect(first.locator("p").last()).not.toBeEmpty();
});

test("a theme filter keeps only documents of that theme", async ({ page }) => {
  await page.getByLabel("Logement", { exact: true }).check();
  await search(page, DIVORCE);

  const cards = page.getByRole("listitem");
  await expect(cards.first()).toBeVisible();
  for (const card of await cards.all())
    await expect(card).toContainText("Logement");
});

test("an off-topic query shows no good matches and no button", async ({
  page,
}) => {
  await search(page, "Quelle est la meilleure recette de tarte aux pommes ?");

  await expect(page.getByTestId("no-match")).toContainText(
    "Aucun résultat pertinent",
  );
  await expect(page.getByRole("button", { name: /Chercher/ })).toHaveCount(0);
  await expect(page.getByRole("listitem")).toHaveCount(0);
});

test("a filtered query with no good match offers to search all themes", async ({
  page,
}) => {
  await page.getByLabel("Fiscalité", { exact: true }).check();
  await search(page, DIVORCE);

  await expect(page.getByTestId("no-match")).toContainText(
    "Aucun résultat pertinent",
  );
  await page
    .getByRole("button", { name: "Chercher dans tous les thèmes" })
    .click();

  await expect(page.getByRole("listitem")).toHaveCount(5);
  await expect(page.getByLabel("Fiscalité", { exact: true })).not.toBeChecked();
});
