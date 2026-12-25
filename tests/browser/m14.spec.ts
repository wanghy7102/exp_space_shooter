import { expect, test } from "@playwright/test";

test.use({
  baseURL: "http://127.0.0.1:4174",
  viewport: { width: 390, height: 844 },
});

test("M14: renders Boss 2 Phase 2 escorts cleanly, freezes boss telegraph on pause, and cleans up on defeat", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.clock.install();
  await page.goto("./?wave=20&autostart=1&weaponLevel=4");

  await expect(page.getByTestId("boss-name")).toContainText("Twin Striker", {
    timeout: 8_000,
  });

  // Trigger Phase 2 and track escort counts via the fixture's EventLoop.
  await page.evaluate(async () => {
    const moduleUrl = "/src/events/EventLoop.ts";
    const { EventLoop } = (await import(moduleUrl)) as {
      EventLoop: {
        prototype: { emit: (event: Record<string, unknown>) => void };
      };
    };
    const emit = EventLoop.prototype.emit;
    let stage2Triggered = false;
    let defeatQueued = false;
    const w = window as unknown as {
      __m14Escorts?: number;
      __m14LastEnemies?: number;
      __m14TriggerDefeat?: () => void;
    };
    w.__m14Escorts = 0;
    w.__m14LastEnemies = 0;
    EventLoop.prototype.emit = function (
      this: unknown,
      event: Record<string, unknown>,
    ) {
      emit.call(this, event);
      if (event.type === "render:enemies" && Array.isArray(event.enemies)) {
        w.__m14LastEnemies = event.enemies.length;
      }
      if (event.type === "boss:escortRequest") {
        w.__m14Escorts = (w.__m14Escorts ?? 0) + Number(event.count ?? 0);
      }
      if (
        event.type === "render:boss" &&
        event.boss &&
        typeof event.boss === "object"
      ) {
        const boss = event.boss as {
          id: number;
          maxHp: number;
          shielded: boolean;
        };
        if (defeatQueued) {
          defeatQueued = false;
          emit.call(this, {
            type: "collision:playerShotHitEnemy",
            projectileId: -2,
            enemyId: boss.id,
            damage: boss.maxHp,
          });
          return;
        }
        if (!stage2Triggered && !boss.shielded) {
          stage2Triggered = true;
          emit.call(this, {
            type: "collision:playerShotHitEnemy",
            projectileId: -1,
            enemyId: boss.id,
            damage: Math.ceil(boss.maxHp / 3),
          });
        }
      }
    };
    w.__m14TriggerDefeat = () => {
      defeatQueued = true;
    };
  });

  await page.clock.pauseAt(
    new Date(await page.evaluate(() => Date.now() + 200)),
  );
  // Step in small increments until the boss Phase 2 telegraph warning appears.
  await expect
    .poll(
      async () => {
        await page.clock.runFor(100);
        return page.getByTestId("boss-warning").isVisible();
      },
      { intervals: [10], timeout: 10_000 },
    )
    .toBe(true);
  await expect(page.getByTestId("boss-warning")).toBeVisible();

  // Pause must freeze the boss telegraph countdown cleanly.
  await page.keyboard.press("Escape");
  await page.clock.runFor(64);
  await expect(page.getByTestId("run-status")).toHaveText("paused");
  await page.clock.runFor(1500);
  await expect(page.getByTestId("boss-warning")).toBeVisible();

  // Resume and let Phase 2 fire its escort flight, then defeat boss to verify cleanup.
  await page.keyboard.press("Escape");
  await page.clock.runFor(64);
  await expect(page.getByTestId("run-status")).toHaveText("playing");
  await page.clock.runFor(1600);
  const escortsRequested = await page.evaluate(
    () => (window as unknown as { __m14Escorts?: number }).__m14Escorts ?? 0,
  );
  expect(escortsRequested).toBeGreaterThan(0);
  await page.evaluate(() => {
    (
      window as unknown as { __m14TriggerDefeat?: () => void }
    ).__m14TriggerDefeat?.();
  });
  await page.clock.runFor(100);
  await expect(page.getByTestId("run-status")).toHaveText("destroying");
  const remainingAfterDefeat = await page.evaluate(
    () =>
      (window as unknown as { __m14LastEnemies?: number }).__m14LastEnemies ??
      -1,
  );
  expect(remainingAfterDefeat).toBe(0);
  await expect(page.getByTestId("wave-number")).toHaveText("20 / 84");
  await page.clock.resume();

  expect(errors).toEqual([]);
});

test("M14: renders Boss 6 Eclipse Sovereign in portrait with zero page errors", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.clock.install();
  await page.goto("./?wave=84&autostart=1&weaponLevel=4");
  await page.clock.pauseAt(
    new Date(await page.evaluate(() => Date.now() + 200)),
  );
  await page.clock.runFor(6500);
  await expect(page.getByTestId("boss-name")).toContainText(
    "Eclipse Sovereign",
    { timeout: 8_000 },
  );
  await page.clock.runFor(2000);
  await expect(page.getByTestId("boss-hud")).toBeVisible();
  await page.clock.resume();
  expect(errors).toEqual([]);
});
