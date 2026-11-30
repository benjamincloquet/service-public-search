import { expect, test, type Page } from "@playwright/test";

const DIVORCE = "Comment divorcer à l'amiable ?";

async function search(page: Page, query: string) {
  await page.getByLabel("Votre question").fill(query);
  await page.getByRole("button", { name: "Rechercher" }).click();
}

const results = (page: Page) =>
  page.getByTestId("results").getByRole("listitem");

async function pickTheme(page: Page, theme: string) {
  await page.getByRole("combobox", { name: "Thèmes" }).click();
  await page.getByRole("option", { name: theme, exact: true }).click();
  await page.keyboard.press("Escape");
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("a query shows up to 5 cards with the expected fields", async ({
  page,
}) => {
  await search(page, DIVORCE);

  const cards = results(page);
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
  await pickTheme(page, "Logement");
  await search(page, DIVORCE);

  const cards = results(page);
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
  await expect(results(page)).toHaveCount(0);
});

test("a filtered query with no good match offers to search all themes", async ({
  page,
}) => {
  await pickTheme(page, "Fiscalité");
  await search(page, DIVORCE);

  await expect(page.getByTestId("no-match")).toContainText(
    "Aucun résultat pertinent",
  );
  await page
    .getByRole("button", { name: "Chercher dans tous les thèmes" })
    .click();

  await expect(results(page)).toHaveCount(5);
  await expect(
    page.getByRole("button", { name: "Retirer Fiscalité" }),
  ).toHaveCount(0);
});

test("clicking an example runs it and hides the onboarding", async ({
  page,
}) => {
  await page
    .getByRole("button", { name: "Comment divorcer à l'amiable ?" })
    .click();

  await expect(page.getByLabel("Votre question")).toHaveValue(
    "Comment divorcer à l'amiable ?",
  );
  await expect(page.getByTestId("onboarding")).toHaveCount(0);
  await expect(results(page).first()).toBeVisible();
});

test("an unreachable backend shows the API's message, not a parse error", async ({
  page,
}) => {
  await page.route("**/api/search", (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({ error: "The database is not reachable." }),
    }),
  );
  await search(page, DIVORCE);
  await expect(page.getByText("The database is not reachable.")).toBeVisible();
});
