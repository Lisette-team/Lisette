import { render } from "@testing-library/react-native";

import { SPINES, Spine } from "@/features/library/parts";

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
