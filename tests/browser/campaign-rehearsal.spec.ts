import { expect, test, type Page } from "@playwright/test";
import type { EventLoop } from "../../src/events/EventLoop";
import type { Events } from "../../src/events/types";
import { startCampaign } from "./navigation";

test.use({ baseURL: "http://127.0.0.1:4174" });

type CampaignEvent = Events[keyof Events];

/** Accelerate combat only in the browser fixture. Navigation and saves are real. */
async function installCampaignDriver(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const moduleUrl = "/src/events/EventLoop.ts";
    const { EventLoop } = (await import(moduleUrl)) as {
      EventLoop: { prototype: EventLoop<Events> };
    };
    const emit = EventLoop.prototype.emit;
    let hitId = 0;
    EventLoop.prototype.emit = function (
      this: EventLoop<Events>,
      event: CampaignEvent,
    ) {
      emit.call(this, event);
      if (event.type !== "enemy:spawn" && event.type !== "boss:spawn") return;
      emit.call(this, {
        type: "collision:playerShotHitEnemy",
        projectileId: --hitId,
        enemyId: event.type === "boss:spawn" ? event.bossId : event.enemyId,
        damage: Number.MAX_SAFE_INTEGER,
      });
    };
  });
}

/** Verify seamless non-boss progression and in-flight rewards via native keyboard. */
async function playWaves(
  page: Page,
  first: number,
  last: number,
): Promise<void> {
  for (let wave = first; wave <= last; wave++) {
    await expect(page.getByTestId("wave-number")).toHaveText(`${wave} / 30`);
    if (wave === 30) {
      await page.clock.runFor(12_000);
      await expect(page.getByTestId("run-status")).toHaveText("victory");
      await expect(page.getByTestId("score")).toBeVisible();
      continue;
    }
    if (wave % 5 === 0) {
      await page.clock.runFor(12_000);
      await expect(page.getByTestId("run-status")).toHaveText("choosing");
      await page.keyboard.down("ArrowUp");
      await page.clock.runFor(950);
      await page.keyboard.up("ArrowUp");
      await expect(page.getByTestId("wave-number")).toHaveText(
        `${wave + 1} / 30`,
      );
      continue;
    }
    await expect
      .poll(
        async () => {
          await page.clock.runFor(400);
          return page.getByTestId("wave-number").textContent();
        },
        { intervals: [10] },
      )
      .toBe(`${wave + 1} / 30`);
  }
}

test("rehearses all 30 waves from a new campaign and from a reloaded boss checkpoint", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.clock.install();
  await page.goto("./");
  await expect(page.getByTestId("run-status")).toHaveText("title");
  await installCampaignDriver(page);
  await startCampaign(page);
  await playWaves(page, 1, 30);
  await expect(page.getByTestId("run-outcome")).toHaveText("Victory");

  await page.evaluate(() =>
    localStorage.removeItem("space-shooter:checkpoint:v1"),
  );
  await page.reload();
  await expect(page.getByTestId("run-status")).toHaveText("title");
  await installCampaignDriver(page);
  await startCampaign(page);
  await playWaves(page, 1, 5);
  await page.reload();
  await expect(page.getByTestId("run-status")).toHaveText("checkpoint-prompt");
  await installCampaignDriver(page);
  await expect(page.getByTestId("continue-button")).toBeFocused();
  // Freeze before Continue so the fixture cannot score during a slow browser round trip.
  await page.clock.pauseAt(
    new Date(await page.evaluate(() => Date.now() + 1000)),
  );
  await page.keyboard.press("Enter");
  await page.clock.runFor(100);
  await expect(page.getByTestId("run-status")).toHaveText("playing");
  await expect(page.getByTestId("score")).toHaveText("0");
  await expect(page.getByTestId("lives")).toHaveText("3");
  await page.clock.resume();
  await playWaves(page, 6, 30);
  await expect(page.getByTestId("run-outcome")).toHaveText("Victory");
  await page.keyboard.press("Shift+Tab");
  await expect(
    page.getByRole("button", { name: "Return to Title" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("run-status")).toHaveText("title");
  await expect(page.getByTestId("continue-button")).toBeHidden();
});
