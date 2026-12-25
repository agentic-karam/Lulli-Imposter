import { type Browser, type BrowserContext, devices, expect, type Page, test } from "@playwright/test";

const NAMES = ["Karam", "Priya", "Raj", "Simran", "Dev", "Anika", "Harpreet Singh", "Zoe", "Maximilian the Great", "Mo", "Tara", "Kabir"];
type Seat = { name: string; context: BrowserContext; page: Page };

async function phone(browser: Browser, name: string): Promise<Seat> {
  const context = await browser.newContext({ ...devices["Pixel 7"] });
  return { name, context, page: await context.newPage() };
}
async function join(seat: Seat, url: string) {
  await seat.page.goto(url);
  await seat.page.getByLabel("Your name").fill(seat.name);
  await seat.page.getByRole("button", { name: "Join game" }).click();
  await expect(seat.page.getByTestId("players")).toContainText(`${seat.name} (you)`);
}
async function peek({ page }: Seat) {
  const card = page.getByTestId("card");
  await card.scrollIntoViewIfNeeded();
  await expect(page.getByTestId("secret")).toHaveCount(0);
  const box = (await card.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  const content = await page.getByTestId("secret").innerText();
  const imposter = (await card.innerText()).includes("You're the imposter");
  await page.mouse.up();
  await expect(page.getByTestId("secret")).toHaveCount(0);
  return { content, imposter };
}
async function setUp(browser: Browser, names: string[]) {
  const seats = await Promise.all(names.map((n) => phone(browser, n)));
  const host = seats[0];
  await host.page.goto("/host");
  await host.page.getByLabel("Email").fill("admin123");
  await host.page.getByLabel("Password").fill("admin123");
  await host.page.getByRole("button", { name: "Sign in" }).click();
  await host.page.getByRole("button", { name: "Create a game" }).click();
  await host.page.waitForURL(/\/g\/[A-Z]{5}$/);
  const url = host.page.url();
  await join(host, url);
  await Promise.all(seats.slice(1).map((s) => join(s, url)));
  return { seats, host, url };
}
async function vote(host: Seat, names: string[]) {
  const panel = host.page.getByTestId("vote");
  for (const n of names) await panel.getByRole("button", { name: n }).click();
  await host.page.getByRole("button", { name: "Vote them out" }).click();
  await host.page.getByRole("alertdialog").getByRole("button", { name: "Vote them out" }).click();
}
const noSideScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);

test("12 phones play a full game", async ({ browser }) => {
  const { seats, host } = await setUp(browser, NAMES);
  const errors: string[] = [];
  for (const s of seats) s.page.on("pageerror", (e) => errors.push(`${s.name}: ${e.message}`));
  for (const s of seats) await expect(s.page.getByTestId("link")).toHaveAttribute("data-link", "live");
  await expect(host.page.getByText("12 in the room")).toBeVisible();
  await noSideScroll(host.page);

  const ROUNDS = 4;
  for (let i = 0; i < 8 - ROUNDS; i++) await host.page.getByRole("button", { name: "Fewer rounds" }).click();
  await host.page.getByRole("button", { name: "Start game" }).click();

  const imposters: string[] = [];
  for (let round = 1; round <= ROUNDS; round++) {
    await Promise.all(seats.map((s) => expect(s.page.getByRole("heading", { name: `Round ${round} of ${ROUNDS}` })).toBeVisible()));
    const cards: Awaited<ReturnType<typeof peek>>[] = [];
    for (const s of seats) cards.push(await peek(s));
    const found = seats.filter((_, i) => cards[i].imposter);
    expect(found).toHaveLength(1);
    const word = cards.find((c) => !c.imposter)!.content;
    expect(cards.filter((c) => c.content === word)).toHaveLength(11);
    expect(cards.find((c) => c.imposter)!.content).not.toBe(word);
    for (const s of seats) expect(await s.page.content()).not.toContain(word);
    imposters.push(found[0].name);
    await noSideScroll(host.page);

    const innocent = NAMES.filter((n) => n !== found[0].name);
    const escapes = round === 2;
    const subRounds = escapes ? 4 : round;
    for (let sub = 1; sub <= subRounds; sub++) {
      const last = sub === subRounds;
      await vote(host, last && !escapes ? [found[0].name, innocent[(sub - 1) * 2]] : innocent.slice((sub - 1) * 2, sub * 2));
      if (!last) await expect(host.page.getByText(`${12 - sub * 2} still in`)).toBeVisible();
    }
    for (const s of seats) {
      await expect(s.page.getByTestId("result")).toContainText(escapes ? "Fooled you all!" : "Busted!");
      await expect(s.page.getByTestId("result")).toContainText(word);
      await expect(s.page.getByTestId("result")).toContainText(found[0].name);
    }
    if (round < ROUNDS) await host.page.getByRole("button", { name: `Start round ${round + 1}` }).dblclick();
  }
  expect(new Set(imposters).size).toBe(ROUNDS);

  const guest = seats[5].page;
  await expect(guest.getByText("That's the game!")).toBeVisible();
  await guest.getByRole("tab", { name: "Leaders" }).click();
  const totals = await guest.getByTestId("total").allInnerTexts();
  expect(totals).toHaveLength(12);
  expect(totals.reduce((sum, t) => sum + Number(t.slice(1)), 0)).toBe(ROUNDS * 24);
  await guest.getByRole("tab", { name: "History" }).click();
  await expect(guest.getByTestId("history").locator("details")).toHaveCount(ROUNDS);
  await noSideScroll(guest);
  expect(errors).toEqual([]);
  await Promise.all(seats.map((s) => s.context.close()));
});

test("dropped connections, closed browsers and new phones all get back in", async ({ browser }) => {
  const { seats, host, url } = await setUp(browser, NAMES.slice(0, 6));
  await host.page.getByRole("button", { name: "Start game" }).click();
  for (const s of seats) await expect(s.page.getByTestId("card")).toBeVisible();

  // Signal lost while the round moves on, then back.
  const [, priya, raj, simran] = seats;
  await priya.context.setOffline(true);
  await expect(priya.page.getByTestId("link")).toHaveAttribute("data-link", "offline");
  await host.page.getByRole("button", { name: "Void this round" }).click();
  await host.page.getByRole("button", { name: "Void round" }).click();
  await host.page.getByRole("button", { name: "Start round 1" }).click();
  await expect(host.page.getByTestId("card")).toBeVisible();
  await priya.context.setOffline(false);
  await expect(priya.page.getByTestId("link")).toHaveAttribute("data-link", "live");
  await expect(priya.page.getByTestId("card")).toBeVisible();
  expect((await peek(priya)).content).toBeTruthy();

  // Tab closed and reopened in the same browser: same seat, same card.
  const before = await peek(raj);
  await raj.page.close();
  raj.page = await raj.context.newPage();
  await raj.page.goto(url);
  expect(await peek(raj)).toEqual(before);

  // Everything lost: a different browser takes the seat back, without the live card.
  const fresh = await phone(browser, simran.name);
  await fresh.page.goto(url);
  await fresh.page.getByRole("button", { name: simran.name }).click();
  await fresh.page.getByRole("button", { name: `I'm ${simran.name}, let me in` }).click();
  await expect(fresh.page.getByText("Welcome back!")).toBeVisible();
  await expect(simran.page.getByText("Your seat was opened on another phone")).toBeVisible();
  await expect(host.page.getByText(`${simran.name} is back`)).toBeVisible();
  await Promise.all([...seats, fresh].map((s) => s.context.close()));
});

test("a 3-player game works, even with one phone's socket blocked", async ({ browser }) => {
  const { seats, host } = await setUp(browser, NAMES.slice(0, 3));
  const late = seats[2];
  await late.page.routeWebSocket(/\/ws$/, (ws) => ws.close());
  await late.page.reload();
  await expect(late.page.getByTestId("link")).toHaveAttribute("data-link", "catching-up");
  await host.page.getByRole("button", { name: "Start game" }).click();
  await expect(late.page.getByTestId("card")).toBeVisible({ timeout: 6000 });
  await expect(late.page.getByRole("heading", { name: "Round 1 of 3" })).toBeVisible();
  await vote(host, [late.name]);
  for (const s of seats) await expect(s.page.getByTestId("result")).toContainText("was the imposter");
  await expect(host.page.getByTestId("result")).toBeInViewport();
  await Promise.all(seats.map((s) => s.context.close()));
});
