import { expect, test, type Page } from "@playwright/test";
import type { EventLoop } from "../../src/events/EventLoop";
import type { Events } from "../../src/events/types";
import { startCampaign } from "./navigation";

test.use({ baseURL: "http://127.0.0.1:4174" });

type CampaignEvent = Events[keyof Events];

/** Accelerate combat only in the browser fixture. Progression and scoring are real. */
async function installCampaignDriver(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const moduleUrl = "/src/events/EventLoop.ts";
    const { EventLoop } = (await import(moduleUrl)) as {
      EventLoop: { prototype: EventLoop<Events> };
    };
    const emit = EventLoop.prototype.emit;
    let hitId = 0;
    let fastForwarding = false;
    EventLoop.prototype.emit = function (
      this: EventLoop<Events>,
      event: CampaignEvent,
    ) {
      if (event.type === "advance" && !fastForwarding) {
        fastForwarding = true;
        try {
          for (let i = 0; i < 6; i++) emit.call(this, event);
        } finally {
          fastForwarding = false;
        }
        return;
      }
      emit.call(this, event);
      if (event.type === "collider:satellite") {
        emit.call(this, {
          type: "satellite:destroyed",
          x: event.box.x,
          y: event.box.y,
          kind: event.kind,
          projectileId: --hitId,
        });
        return;
      }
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

test("rehearses all 84 waves earning lives 4..9 and restarts cleanly via fresh Enter", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.clock.install();
  await page.goto("./");
  await expect(page.getByTestId("run-status")).toHaveText("title");
  await installCampaignDriver(page);
  await startCampaign(page);
  await expect(page.getByTestId("run-status")).toHaveText("playing");

  await page.clock.pauseAt(
    new Date(await page.evaluate(() => Date.now() + 200)),
  );
  await expect
    .poll(
      async () => {
        await page.clock.runFor(1000);
        return page.getByTestId("run-status").textContent();
      },
      { intervals: [10], timeout: 90_000 },
    )
    .toBe("victory");

  await expect(page.getByTestId("wave-number")).toHaveText("84 / 84");
  await expect(page.getByTestId("lives")).toHaveText("9");
  await expect(page.getByTestId("run-outcome")).toHaveText("Victory");
  await expect(page.getByTestId("overlay-actions")).toBeHidden();
  await expect(page.getByTestId("overlay-controls")).toBeHidden();
  await expect(page.getByTestId("restart-prompt")).toHaveText(
    "PRESS ENTER OR CLICK TO RESTART",
  );
  await page.clock.resume();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("run-status")).toHaveText("playing");
  await expect(page.getByTestId("wave-number")).toHaveText("1 / 84");
  await expect(page.getByTestId("lives")).toHaveText("3");
  await expect(page.getByTestId("score")).toHaveText("0");
});
