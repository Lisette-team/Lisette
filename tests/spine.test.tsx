import { render } from "@testing-library/react-native";

import { SPINES, ShelfDrawing, Spine } from "@/features/library/parts";

test("the stripes on a spine are drawn in a colour that shows against its fill", async () => {
  for (const [index, look] of SPINES.entries()) {
    expect(look.band).toBeDefined();
    expect(look.band).not.toBe(look.fill);
    const view = await render(<Spine title="Carte" index={0} width={30} height={150} color={index} />);
    const bands = view.getAllByTestId("spine-band");
    expect(bands).toHaveLength(2);
    for (const band of bands) expect(band).toHaveStyle({ backgroundColor: look.band });
    await view.unmount();
  }
});

test("a decorative shelf has ornaments on its spines and no titles", async () => {
  const view = await render(<ShelfDrawing titles={["Aripi", "Marea", "Iarna"]} ornament />);
  expect(view.getAllByTestId("spine-ornament", { includeHiddenElements: true })).toHaveLength(3);
  expect(view.queryByText("Aripi", { includeHiddenElements: true })).toBeNull();
});

test("a shelf of real books still writes their titles up the spines", async () => {
  const view = await render(<ShelfDrawing titles={["Aripi"]} />);
  expect(view.getByText("Aripi", { includeHiddenElements: true })).toBeOnTheScreen();
  expect(view.queryByTestId("spine-ornament", { includeHiddenElements: true })).toBeNull();
});

test("a shelf can be drawn lower, so it takes less of a page", async () => {
  const flat = (style: unknown) => Object.assign({}, ...[style].flat(3).filter(Boolean)) as { height: number };
  const low = await render(<ShelfDrawing titles={["Aripi", "Marea", "Iarna"]} height={70} ornament />);
  const tall = await render(<ShelfDrawing titles={["Aripi", "Marea", "Iarna"]} ornament />);
  const heights = (view: typeof low) => view.getAllByTestId("spine", { includeHiddenElements: true }).map((spine) => flat(spine.props.style).height);
  expect(Math.max(...heights(low))).toBeLessThanOrEqual(70 * 1.4);
  expect(Math.min(...heights(low))).toBeGreaterThanOrEqual(70);
  expect(Math.min(...heights(tall))).toBeGreaterThanOrEqual(150);
});
