/** Insert the ranked history once per finished run, keeping restart last. */
export function showLeaderboard(
  prompt: HTMLElement,
  scores: readonly number[],
  rank: number | null,
): void {
  const board = document.createElement("section");
  board.className = "leaderboard";
  const heading = document.createElement("h3");
  heading.textContent = "Leaderboard";
  const list = document.createElement("ol");
  scores.forEach((score, index) => {
    const row = document.createElement("li");
    const place = document.createElement("span");
    place.textContent = String(index + 1).padStart(2, "0");
    const value = document.createElement("strong");
    value.textContent = String(score);
    row.append(place, value);
    if (rank === index + 1) {
      row.setAttribute("aria-current", "true");
      const you = document.createElement("small");
      you.textContent = "This run";
      row.insertBefore(you, value);
    }
    list.append(row);
  });
  board.append(heading, list);
  prompt.before(board);
}
