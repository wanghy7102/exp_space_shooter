import { expect, test } from "@playwright/test";

test("loads original backdrop and gates combat audio behind input and mute", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => {
    const create = AudioContext.prototype.createOscillator;
    AudioContext.prototype.createOscillator = function () {
      const root = document.documentElement;
      root.dataset.oscillators = String(
        Number(root.dataset.oscillators ?? "0") + 1,
      );
      return create.call(this);
    };
  });
  const backdrop = page.waitForResponse(
    (response) => /deep-space[^/]*\.jpg$/.test(response.url()) && response.ok(),
  );
  await page.goto("./");
  await backdrop;
  await expect(page.locator("canvas")).toBeVisible();

  const root = page.locator("html");
  await expect(root).not.toHaveAttribute("data-oscillators");
  await page.keyboard.press("Space");
  await expect(root).toHaveAttribute("data-oscillators", "1");

  await page.getByRole("button", { name: "Mute audio", exact: true }).focus();
  await page.keyboard.press("Space");
  await expect(
    page.getByRole("button", { name: "Unmute audio" }),
  ).toBeFocused();
  await page.getByRole("heading", { name: "Space Shooter" }).click();
  await page.keyboard.press("Space");
  await expect(root).toHaveAttribute("data-oscillators", "1");

  await page.reload();
  const unmute = page.getByRole("button", { name: "Unmute audio" });
  await expect(unmute).toBeVisible();
  await unmute.click();
  await page.keyboard.press("Space");
  await expect(root).toHaveAttribute("data-oscillators", "1");
  expect(errors).toEqual([]);
});

test("damage plays a distinct cue and retry closes the old audio context", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (when) {
      const root = document.documentElement;
      if (this.type === "sawtooth") root.dataset.damageCue = "started";
      return start.call(this, when);
    };
    const close = AudioContext.prototype.close;
    AudioContext.prototype.close = function () {
      document.documentElement.dataset.audioContext = "closed";
      return close.call(this);
    };
  });
  await page.goto("./");
  await expect(page.locator("canvas")).toBeVisible();
  await page.keyboard.down("ArrowUp");
  await page.waitForTimeout(1400);
  await page.keyboard.up("ArrowUp");

  const root = page.locator("html");
  await expect(root).toHaveAttribute("data-damage-cue", "started", {
    timeout: 15000,
  });
  await expect(page.getByTestId("run-status")).toHaveText("game-over", {
    timeout: 15000,
  });
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("run-status")).toHaveText("playing");
  await expect(root).toHaveAttribute("data-audio-context", "closed");
});
