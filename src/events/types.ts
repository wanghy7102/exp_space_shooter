export type Events = {
  advance: { type: "advance" };
  move: { type: "move" };
  render: { type: "render" };
  marker: { type: "marker"; x: number };
};
